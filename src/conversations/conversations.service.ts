import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CHAT_EVENTS } from '../common/events/chat-events';
import { DomainEventsService } from '../common/events/domain-events.service';
import { buildPairKey } from '../common/utils/conversation.utils';
import { ConversationParticipant, ConversationParticipantStatus } from '../conversation-participants/entities/conversation-participant.entity';
import { ConversationParticipantsService } from '../conversation-participants/conversation-participants.service';
import { Fan } from '../fans/entities/fan.entity';
import { FanMapper } from '../fans/mappers/fan.mapper';
import { FansService } from '../fans/fans.service';
import { PresenceService } from '../presence/presence.service';
import { ConversationSummaryDto } from './dto/conversation-response.dto';
import { Conversation, ConversationType } from './entities/conversation.entity';
import { ConversationMapper } from './mappers/conversation.mapper';
import { ConversationsRepository } from './repositories/conversations.repository';

@Injectable()
export class ConversationsService {
  constructor(
    private readonly conversationsRepository: ConversationsRepository,
    private readonly participantsService: ConversationParticipantsService,
    private readonly fansService: FansService,
    private readonly presenceService: PresenceService,
    private readonly fanMapper: FanMapper,
    private readonly conversationMapper: ConversationMapper,
    private readonly domainEvents: DomainEventsService,
  ) {}

  findByPairKey(fanAId: number, fanBId: number): Promise<Conversation | null> {
    return this.conversationsRepository.findByPairKey(buildPairKey(fanAId, fanBId));
  }

  async findOrCreateDirect(
    initiator: Fan,
    other: Fan,
    otherStatus: ConversationParticipantStatus,
  ): Promise<Conversation> {
    const pairKey = buildPairKey(initiator.id, other.id);
    const existing = await this.conversationsRepository.findByPairKey(pairKey);
    if (existing) {
      this.ensureConversationUsable(existing);
      return existing;
    }

    const conversation = await this.conversationsRepository.save(
      Object.assign(new Conversation(), {
        type: ConversationType.DIRECT,
        pairKey,
        initiatedBy: initiator,
      }),
    );

    await this.participantsService.save(
      Object.assign(new ConversationParticipant(), {
        conversation,
        fan: initiator,
        status: ConversationParticipantStatus.ACTIVE,
      }),
    );
    await this.participantsService.save(
      Object.assign(new ConversationParticipant(), {
        conversation,
        fan: other,
        status: otherStatus,
      }),
    );

    return (await this.conversationsRepository.findById(conversation.id)) ?? conversation;
  }

  async findMyConversations(userId: number): Promise<ConversationSummaryDto[]> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const conversations = await this.conversationsRepository.findForFan(fan.id);
    return Promise.all(conversations.map((conversation) => this.toSummaryDto(conversation, fan.id)));
  }

  async findRequests(userId: number): Promise<ConversationSummaryDto[]> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const conversations = await this.conversationsRepository.findRequestsForFan(fan.id);
    return Promise.all(conversations.map((conversation) => this.toSummaryDto(conversation, fan.id)));
  }

  async accept(userId: number, conversationId: number): Promise<ConversationSummaryDto> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const participant = await this.requireParticipant(conversationId, fan.id);
    if (participant.status !== ConversationParticipantStatus.REQUESTED) {
      throw new BadRequestException('No tienes una solicitud pendiente en esta conversación');
    }
    participant.status = ConversationParticipantStatus.ACTIVE;
    participant.lastReadAt = new Date();
    await this.participantsService.save(participant);

    const conversation = await this.findConversationOrFail(conversationId);
    await this.emitConversationUpdated(conversation);
    return this.toSummaryDto(conversation, fan.id);
  }

  async decline(userId: number, conversationId: number): Promise<{ message: string }> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const participant = await this.requireParticipant(conversationId, fan.id);
    if (participant.status !== ConversationParticipantStatus.REQUESTED) {
      throw new BadRequestException('No tienes una solicitud pendiente en esta conversación');
    }
    participant.status = ConversationParticipantStatus.DECLINED;
    participant.lastReadAt = new Date();
    await this.participantsService.save(participant);

    const conversation = await this.findConversationOrFail(conversationId);
    await this.emitConversationUpdated(conversation);
    return { message: 'Solicitud de mensajes rechazada' };
  }

  async markRead(userId: number, conversationId: number): Promise<void> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const participant = await this.requireParticipant(conversationId, fan.id);
    if (participant.status !== ConversationParticipantStatus.ACTIVE) {
      throw new ForbiddenException('No participas activamente en esta conversación');
    }
    participant.lastReadAt = new Date();
    await this.participantsService.save(participant);
  }

  async ensureActiveParticipant(conversationId: number, fanId: number): Promise<void> {
    const participant = await this.requireParticipant(conversationId, fanId);
    if (participant.status !== ConversationParticipantStatus.ACTIVE) {
      throw new ForbiddenException('No participas activamente en esta conversación');
    }
  }

  async findOtherFan(conversationId: number, fanId: number): Promise<Fan> {
    const other = await this.participantsService.findOther(conversationId, fanId);
    if (!other) {
      throw new NotFoundException('No se encontró al otro participante de la conversación');
    }
    return other.fan;
  }

  async activateForFriends(conversationId: number): Promise<void> {
    const participants = await this.participantsService.findByConversation(conversationId);
    for (const participant of participants) {
      if (participant.status !== ConversationParticipantStatus.ACTIVE) {
        participant.status = ConversationParticipantStatus.ACTIVE;
        await this.participantsService.save(participant);
      }
    }
  }

  // Responder a una solicitud de mensaje equivale a aceptarla
  async activateParticipant(conversationId: number, fanId: number): Promise<void> {
    const participant = await this.participantsService.findByConversationAndFan(conversationId, fanId);
    if (participant && participant.status !== ConversationParticipantStatus.ACTIVE) {
      participant.status = ConversationParticipantStatus.ACTIVE;
      await this.participantsService.save(participant);
    }
  }

  // Un aficionado que había rechazado mensajes puede iniciar una nueva solicitud
  async resetForNewRequest(conversationId: number, senderFanId: number, recipientFanId: number): Promise<void> {
    const sender = await this.participantsService.findByConversationAndFan(conversationId, senderFanId);
    if (sender) {
      sender.status = ConversationParticipantStatus.ACTIVE;
      await this.participantsService.save(sender);
    }
    const recipient = await this.participantsService.findByConversationAndFan(conversationId, recipientFanId);
    if (recipient) {
      recipient.status = ConversationParticipantStatus.REQUESTED;
      await this.participantsService.save(recipient);
    }
  }

  countPendingStrangerRequests(senderFanId: number): Promise<number> {
    return this.conversationsRepository.countPendingStrangerRequests(senderFanId);
  }

  findById(conversationId: number): Promise<Conversation | null> {
    return this.conversationsRepository.findById(conversationId);
  }

  findParticipant(conversationId: number, fanId: number) {
    return this.participantsService.findByConversationAndFan(conversationId, fanId);
  }

  updateLastMessage(conversationId: number, preview: string, sentAt: Date): Promise<void> {
    return this.conversationsRepository.updateLastMessage(conversationId, preview, sentAt);
  }

  async toSummaryDto(conversation: Conversation, fanId: number): Promise<ConversationSummaryDto> {
    const participants = conversation.participants ?? (await this.participantsService.findByConversation(conversation.id));
    const own = participants.find((participant) => participant.fan.id === fanId);
    const other = participants.find((participant) => participant.fan.id !== fanId);
    if (!own || !other) {
      throw new NotFoundException('Conversación sin participantes válidos');
    }
    const presence = await this.presenceService.getPresence(other.fan.id);
    const unreadCount = await this.conversationsRepository.countUnread(
      conversation.id,
      fanId,
      own.lastReadAt,
    );
    // Si el otro rechazó o bloqueó, el remitente también ve ese estado en su bandeja
    const effectiveStatus =
      own.status === ConversationParticipantStatus.ACTIVE && other.status !== ConversationParticipantStatus.ACTIVE
        ? other.status
        : own.status;
    return this.conversationMapper.toSummaryDto(
      conversation,
      effectiveStatus,
      this.fanMapper.toPublicDto(other.fan, presence.online, presence.lastSeenAt),
      unreadCount,
    );
  }

  private async emitConversationUpdated(conversation: Conversation): Promise<void> {
    const summaries = await Promise.all(
      conversation.participants.map(async (participant) => ({
        fanId: participant.fan.id,
        summary: await this.toSummaryDto(conversation, participant.fan.id),
      })),
    );
    this.domainEvents.emit(CHAT_EVENTS.CONVERSATION_UPDATED, {
      conversationId: conversation.id,
      summaries,
    });
  }

  private async findConversationOrFail(conversationId: number): Promise<Conversation> {
    const conversation = await this.conversationsRepository.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException(`Conversación con id ${conversationId} no encontrada`);
    }
    return conversation;
  }

  private async requireParticipant(conversationId: number, fanId: number) {
    const participant = await this.participantsService.findByConversationAndFan(conversationId, fanId);
    if (!participant) {
      throw new ForbiddenException('No participas en esta conversación');
    }
    return participant;
  }

  private ensureConversationUsable(conversation: Conversation): void {
    const statuses = conversation.participants.map((participant) => participant.status);
    if (statuses.includes(ConversationParticipantStatus.BLOCKED)) {
      throw new ForbiddenException('La conversación está bloqueada');
    }
    if (statuses.includes(ConversationParticipantStatus.DECLINED)) {
      throw new ForbiddenException('El destinatario rechazó recibir mensajes de tu parte');
    }
  }
}
