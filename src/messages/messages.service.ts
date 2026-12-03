import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { CHAT_EVENTS } from '../common/events/chat-events';
import { DomainEventsService } from '../common/events/domain-events.service';
import { ConversationParticipantStatus } from '../conversation-participants/entities/conversation-participant.entity';
import { ConversationsService } from '../conversations/conversations.service';
import { Conversation } from '../conversations/entities/conversation.entity';
import { FanBlocksService } from '../fan-blocks/fan-blocks.service';
import { Fan } from '../fans/entities/fan.entity';
import { FansService } from '../fans/fans.service';
import { FriendRequestsService } from '../friend-requests/friend-requests.service';
import { ChatNotificationsService } from '../notifications/chat-notifications.service';
import { PresenceService } from '../presence/presence.service';
import { FindMessagesQueryDto, MESSAGES_PAGE_DEFAULT } from './dto/find-messages-query.dto';
import { MessageResponseDto } from './dto/message-response.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { Message } from './entities/message.entity';
import { MessageMapper } from './mappers/message.mapper';
import { MessagesRepository } from './repositories/messages.repository';

// Un remitente puede tener como máximo 5 solicitudes de mensaje pendientes a desconocidos.
export const MAX_PENDING_STRANGER_REQUESTS = 5;

@Injectable()
export class MessagesService {
  constructor(
    private readonly messagesRepository: MessagesRepository,
    private readonly conversationsService: ConversationsService,
    private readonly fansService: FansService,
    private readonly friendRequestsService: FriendRequestsService,
    private readonly fanBlocksService: FanBlocksService,
    private readonly presenceService: PresenceService,
    private readonly chatNotificationsService: ChatNotificationsService,
    private readonly messageMapper: MessageMapper,
    private readonly domainEvents: DomainEventsService,
  ) {}

  async send(userId: number, dto: SendMessageDto): Promise<MessageResponseDto> {
    const sender = await this.fansService.findActiveByUserOrFail(userId);
    if (sender.id === dto.recipientFanId) {
      throw new BadRequestException('No puedes enviarte un mensaje a ti mismo');
    }
    const recipient = await this.fansService.findActiveByIdOrFail(dto.recipientFanId);
    await this.fanBlocksService.ensureNotBlocked(sender.id, recipient.id);

    const areFriends = await this.friendRequestsService.areFriends(sender.id, recipient.id);
    let conversation = await this.conversationsService.findByPairKey(sender.id, recipient.id);
    // Indica si el receptor aún debe aceptar la conversación (para el correo de solicitud)
    let recipientIsRequested = false;

    if (conversation) {
      const senderParticipant = await this.conversationsService.findParticipant(conversation.id, sender.id);
      const recipientParticipant = await this.conversationsService.findParticipant(conversation.id, recipient.id);

      if (senderParticipant?.status === ConversationParticipantStatus.BLOCKED
        || recipientParticipant?.status === ConversationParticipantStatus.BLOCKED) {
        throw new ForbiddenException('La conversación está bloqueada');
      }

      if (areFriends) {
        // Al hacerse amigos, cualquier solicitud o rechazo anterior queda habilitado
        await this.conversationsService.activateForFriends(conversation.id);
        conversation = (await this.conversationsService.findById(conversation.id)) ?? conversation;
      } else if (senderParticipant?.status === ConversationParticipantStatus.DECLINED) {
        // El remitente había rechazado antes; ahora inicia una nueva solicitud
        if (!recipient.allowStrangerMessages) {
          throw new ForbiddenException('Este aficionado no recibe mensajes de desconocidos');
        }
        await this.ensureStrangerRequestLimit(sender.id);
        await this.conversationsService.resetForNewRequest(conversation.id, sender.id, recipient.id);
        conversation = (await this.conversationsService.findById(conversation.id)) ?? conversation;
        recipientIsRequested = true;
      } else if (senderParticipant?.status === ConversationParticipantStatus.REQUESTED) {
        // Responder a una solicitud de mensaje equivale a aceptarla
        await this.conversationsService.activateParticipant(conversation.id, sender.id);
        conversation = (await this.conversationsService.findById(conversation.id)) ?? conversation;
      } else {
        if (recipientParticipant?.status === ConversationParticipantStatus.DECLINED) {
          throw new ForbiddenException('El destinatario rechazó recibir mensajes de tu parte');
        }
        if (recipientParticipant?.status === ConversationParticipantStatus.REQUESTED) {
          if (!recipient.allowStrangerMessages) {
            throw new ForbiddenException('Este aficionado no recibe mensajes de desconocidos');
          }
          recipientIsRequested = true;
        }
        // Si el receptor ya está ACTIVE, aceptó la conversación y puede seguir recibiendo mensajes
      }
    } else {
      if (!areFriends) {
        if (!recipient.allowStrangerMessages) {
          throw new ForbiddenException('Este aficionado no recibe mensajes de desconocidos');
        }
        await this.ensureStrangerRequestLimit(sender.id);
      }
      conversation = await this.conversationsService.findOrCreateDirect(
        sender,
        recipient,
        areFriends ? ConversationParticipantStatus.ACTIVE : ConversationParticipantStatus.REQUESTED,
      );
      recipientIsRequested = !areFriends;
    }

    const saved = await this.saveMessage(conversation, sender, dto.content);
    await this.conversationsService.updateLastMessage(conversation.id, dto.content, saved.createdAt);
    conversation.lastMessageAt = saved.createdAt;
    conversation.lastMessagePreview = dto.content.slice(0, 255);

    const message = this.messageMapper.toResponseDto(saved);
    const senderSummary = await this.conversationsService.toSummaryDto(conversation, sender.id);
    const recipientSummary = await this.conversationsService.toSummaryDto(conversation, recipient.id);
    this.domainEvents.emit(CHAT_EVENTS.MESSAGE_CREATED, {
      message,
      senderFanId: sender.id,
      recipientFanId: recipient.id,
      senderSummary,
      recipientSummary,
    });

    if (!this.presenceService.isOnline(recipient.id)) {
      this.chatNotificationsService.notifyNewMessage({
        recipientEmail: recipient.person.email ?? '',
        recipientFanId: recipient.id,
        senderName: sender.displayName,
        content: dto.content,
        conversationId: conversation.id,
        isRequest: recipientIsRequested,
      });
    }

    return message;
  }

  // Regla de negocio: máximo 5 solicitudes de mensaje pendientes a desconocidos por remitente
  private async ensureStrangerRequestLimit(senderFanId: number): Promise<void> {
    const pending = await this.conversationsService.countPendingStrangerRequests(senderFanId);
    if (pending >= MAX_PENDING_STRANGER_REQUESTS) {
      throw new ConflictException(
        `Alcanzaste el máximo de ${MAX_PENDING_STRANGER_REQUESTS} solicitudes de mensaje pendientes a desconocidos`,
      );
    }
  }

  async findMessages(
    userId: number,
    conversationId: number,
    query: FindMessagesQueryDto,
  ): Promise<MessageResponseDto[]> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    await this.conversationsService.ensureActiveParticipant(conversationId, fan.id);
    const messages = await this.messagesRepository.findPage(
      conversationId,
      query.before,
      query.limit ?? MESSAGES_PAGE_DEFAULT,
    );
    return messages.map((message) => this.messageMapper.toResponseDto(message));
  }

  async markRead(userId: number, conversationId: number): Promise<{ message: string }> {
    await this.conversationsService.markRead(userId, conversationId);
    return { message: 'Conversación marcada como leída' };
  }

  private async saveMessage(conversation: Conversation, sender: Fan, content: string): Promise<Message> {
    const message = Object.assign(new Message(), {
      conversation,
      sender,
      content,
    });
    const saved = await this.messagesRepository.save(message);
    saved.sender = sender;
    saved.conversation = conversation;
    if (!saved.createdAt) {
      saved.createdAt = new Date();
    }
    return saved;
  }
}
