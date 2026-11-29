import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { CHAT_EVENTS } from '../../common/events/chat-events';
import { DomainEventsService } from '../../common/events/domain-events.service';
import { ConversationParticipantStatus } from '../../conversation-participants/entities/conversation-participant.entity';
import { ConversationsService } from '../../conversations/conversations.service';
import { FriendRequestsService } from '../../friend-requests/friend-requests.service';
import { FansService } from '../../fans/fans.service';
import { PresenceService } from '../../presence/presence.service';
import { ChatAuthService } from './chat-auth.service';

type AuthenticatedSocket = Socket & { data: { userId?: number; fanId?: number } };

type MessageCreatedPayload = {
  message: unknown;
  senderFanId: number;
  recipientFanId: number;
  senderSummary: unknown;
  recipientSummary: unknown;
};

type FriendRequestPayload = {
  request: unknown;
  requesterFanId: number;
  addresseeFanId: number;
};

type ConversationUpdatedPayload = {
  conversationId: number;
  summaries: Array<{ fanId: number; summary: unknown }>;
};

// Canal Socket.IO del chat. Namespace separado para no mezclarlo con los eventos públicos de partidos.
@WebSocketGateway({
  namespace: 'chat',
  cors: { origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(',') },
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ChatGateway.name);
  private readonly unsubscribers: Array<() => void> = [];

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly chatAuthService: ChatAuthService,
    private readonly fansService: FansService,
    private readonly presenceService: PresenceService,
    private readonly friendRequestsService: FriendRequestsService,
    private readonly conversationsService: ConversationsService,
    private readonly domainEvents: DomainEventsService,
  ) {}

  onModuleInit(): void {
    this.unsubscribers.push(
      this.domainEvents.on(CHAT_EVENTS.MESSAGE_CREATED, (payload) =>
        this.onMessageCreated(payload as MessageCreatedPayload),
      ),
      this.domainEvents.on(CHAT_EVENTS.FRIEND_REQUEST_CREATED, (payload) =>
        this.onFriendRequestCreated(payload as FriendRequestPayload),
      ),
      this.domainEvents.on(CHAT_EVENTS.FRIEND_REQUEST_UPDATED, (payload) =>
        this.onFriendRequestUpdated(payload as FriendRequestPayload),
      ),
      this.domainEvents.on(CHAT_EVENTS.CONVERSATION_UPDATED, (payload) =>
        this.onConversationUpdated(payload as ConversationUpdatedPayload),
      ),
    );
  }

  onModuleDestroy(): void {
    for (const unsubscribe of this.unsubscribers) unsubscribe();
  }

  async handleConnection(client: AuthenticatedSocket): Promise<void> {
    try {
      const token = this.extractToken(client);
      const userId = await this.chatAuthService.validateToken(token);
      const fan = await this.fansService.findActiveByUserOrFail(userId);

      client.data.userId = userId;
      client.data.fanId = fan.id;
      this.presenceService.markConnected(fan.id);
      await client.join(this.fanRoom(fan.id));
      client.emit('chat.connected', { fanId: fan.id, online: true });

      const friendIds = await this.friendRequestsService.findFriendIds(fan.id);
      await this.emitPresenceToFriends(fan.id, true, null, friendIds);
      const presences = await this.presenceService.getPresences(friendIds);
      client.emit(
        'chat.presence.snapshot',
        [...presences.values()].map((presence) => ({
          fanId: presence.fanId,
          online: presence.online,
          lastSeenAt: presence.lastSeenAt,
        })),
      );
    } catch (error) {
      this.logger.warn(`Conexión de chat rechazada: ${(error as Error).message}`);
      client.emit('chat.error', { message: 'No se pudo autenticar la conexión al chat' });
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: AuthenticatedSocket): Promise<void> {
    const fanId = client.data.fanId;
    if (!fanId) return;

    const lastSeenAt = await this.presenceService.markDisconnected(fanId);
    if (!lastSeenAt) return;
    const friendIds = await this.friendRequestsService.findFriendIds(fanId);
    await this.emitPresenceToFriends(fanId, false, lastSeenAt, friendIds);
  }

  @SubscribeMessage('chat.read')
  async handleRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: { conversationId?: number },
  ): Promise<{ ok: boolean }> {
    const userId = client.data.userId;
    if (!userId || !body?.conversationId) return { ok: false };
    await this.conversationsService.markRead(userId, body.conversationId);
    return { ok: true };
  }

  @SubscribeMessage('chat.typing')
  async handleTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: { conversationId?: number },
  ): Promise<{ ok: boolean }> {
    const fanId = client.data.fanId;
    if (!fanId || !body?.conversationId) return { ok: false };
    await this.conversationsService.ensureActiveParticipant(body.conversationId, fanId);
    const other = await this.conversationsService.findOtherFan(body.conversationId, fanId);
    const otherParticipant = await this.conversationsService.findParticipant(body.conversationId, other.id);
    if (otherParticipant?.status !== ConversationParticipantStatus.ACTIVE) return { ok: false };
    this.server.to(this.fanRoom(other.id)).emit('chat.typing', {
      conversationId: body.conversationId,
      fanId,
    });
    return { ok: true };
  }

  private onMessageCreated(payload: MessageCreatedPayload): void {
    this.emitToFan(payload.recipientFanId, 'chat.message.new', {
      message: payload.message,
      conversation: payload.recipientSummary,
    });
    this.emitToFan(payload.senderFanId, 'chat.message.new', {
      message: payload.message,
      conversation: payload.senderSummary,
    });
  }

  private onFriendRequestCreated(payload: FriendRequestPayload): void {
    this.emitToFan(payload.addresseeFanId, 'chat.friend_request.new', { request: payload.request });
  }

  private onFriendRequestUpdated(payload: FriendRequestPayload): void {
    this.emitToFan(payload.requesterFanId, 'chat.friend_request.updated', { request: payload.request });
    this.emitToFan(payload.addresseeFanId, 'chat.friend_request.updated', { request: payload.request });
  }

  private onConversationUpdated(payload: ConversationUpdatedPayload): void {
    for (const entry of payload.summaries) {
      this.emitToFan(entry.fanId, 'chat.conversation.updated', { conversation: entry.summary });
    }
  }

  private async emitPresenceToFriends(
    fanId: number,
    online: boolean,
    lastSeenAt: Date | null,
    friendIds: number[],
  ): Promise<void> {
    const payload = { fanId, online, lastSeenAt: lastSeenAt?.toISOString() ?? null };
    for (const friendId of friendIds) {
      this.emitToFan(friendId, 'chat.presence.updated', payload);
    }
  }

  private emitToFan(fanId: number, event: string, payload: unknown): void {
    this.server?.to(this.fanRoom(fanId)).emit(event, payload);
  }

  private fanRoom(fanId: number): string {
    return `fan:${fanId}`;
  }

  private extractToken(client: Socket): string {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.length > 0) {
      return authToken;
    }
    const [scheme, token] = client.handshake.headers.authorization?.split(' ') ?? [];
    if (scheme === 'Bearer' && token) {
      return token;
    }
    throw new Error('Falta el token de acceso');
  }
}
