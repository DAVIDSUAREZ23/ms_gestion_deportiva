import { ConflictException, ForbiddenException } from '@nestjs/common';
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
import { Message, MessageType } from './entities/message.entity';
import { MessageMapper } from './mappers/message.mapper';
import { MessagesRepository } from './repositories/messages.repository';
import { MAX_PENDING_STRANGER_REQUESTS, MessagesService } from './messages.service';

const SENDER = Object.assign(new Fan(), {
  id: 1,
  userId: 10,
  displayName: 'Ana',
  email: 'ana@correo.com',
  allowStrangerMessages: true,
  active: true,
});

const RECIPIENT = Object.assign(new Fan(), {
  id: 2,
  userId: 20,
  displayName: 'Beto',
  email: 'beto@correo.com',
  allowStrangerMessages: true,
  active: true,
});

function buildConversation(
  senderStatus: ConversationParticipantStatus,
  recipientStatus: ConversationParticipantStatus,
): Conversation {
  return Object.assign(new Conversation(), {
    id: 5,
    type: 'DIRECT',
    pairKey: '1:2',
    lastMessageAt: null,
    lastMessagePreview: null,
    createdAt: new Date('2026-11-01T10:00:00'),
    participants: [
      { id: 1, conversation: { id: 5 }, fan: SENDER, status: senderStatus, lastReadAt: null },
      { id: 2, conversation: { id: 5 }, fan: RECIPIENT, status: recipientStatus, lastReadAt: null },
    ],
  });
}

describe('MessagesService (Chat)', () => {
  let messagesRepository: { save: jest.Mock; findPage: jest.Mock };
  let conversationsService: {
    findByPairKey: jest.Mock;
    findParticipant: jest.Mock;
    activateForFriends: jest.Mock;
    activateParticipant: jest.Mock;
    resetForNewRequest: jest.Mock;
    findById: jest.Mock;
    findOrCreateDirect: jest.Mock;
    countPendingStrangerRequests: jest.Mock;
    toSummaryDto: jest.Mock;
    updateLastMessage: jest.Mock;
  };
  let fansService: { findActiveByUserOrFail: jest.Mock; findActiveByIdOrFail: jest.Mock };
  let friendRequestsService: { areFriends: jest.Mock };
  let fanBlocksService: { ensureNotBlocked: jest.Mock };
  let presenceService: { isOnline: jest.Mock };
  let chatNotificationsService: { notifyNewMessage: jest.Mock };
  let domainEvents: { emit: jest.Mock };
  let service: MessagesService;

  beforeEach(() => {
    const savedMessage = Object.assign(new Message(), {
      id: 99,
      conversation: { id: 5 },
      sender: SENDER,
      content: 'Hola',
      type: MessageType.TEXT,
      createdAt: new Date('2026-11-01T10:00:00'),
    });

    messagesRepository = {
      save: jest.fn().mockResolvedValue(savedMessage),
      findPage: jest.fn().mockResolvedValue([savedMessage]),
    };
    conversationsService = {
      findByPairKey: jest.fn().mockResolvedValue(null),
      findParticipant: jest.fn(),
      activateForFriends: jest.fn().mockResolvedValue(undefined),
      activateParticipant: jest.fn().mockResolvedValue(undefined),
      resetForNewRequest: jest.fn().mockResolvedValue(undefined),
      findById: jest.fn(),
      findOrCreateDirect: jest.fn(),
      countPendingStrangerRequests: jest.fn().mockResolvedValue(0),
      toSummaryDto: jest.fn().mockResolvedValue({ id: 5 }),
      updateLastMessage: jest.fn().mockResolvedValue(undefined),
    };
    fansService = {
      findActiveByUserOrFail: jest.fn().mockResolvedValue(SENDER),
      findActiveByIdOrFail: jest.fn().mockResolvedValue(RECIPIENT),
    };
    friendRequestsService = { areFriends: jest.fn().mockResolvedValue(false) };
    fanBlocksService = { ensureNotBlocked: jest.fn().mockResolvedValue(undefined) };
    presenceService = { isOnline: jest.fn().mockReturnValue(true) };
    chatNotificationsService = { notifyNewMessage: jest.fn() };
    domainEvents = { emit: jest.fn() };

    service = new MessagesService(
      messagesRepository as unknown as MessagesRepository,
      conversationsService as unknown as ConversationsService,
      fansService as unknown as FansService,
      friendRequestsService as unknown as FriendRequestsService,
      fanBlocksService as unknown as FanBlocksService,
      presenceService as unknown as PresenceService,
      chatNotificationsService as unknown as ChatNotificationsService,
      new MessageMapper(),
      domainEvents as unknown as DomainEventsService,
    );
  });

  it('envía a un amigo y no manda correo si está en línea', async () => {
    const conversation = buildConversation(
      ConversationParticipantStatus.ACTIVE,
      ConversationParticipantStatus.ACTIVE,
    );
    conversationsService.findByPairKey.mockResolvedValue(conversation);
    conversationsService.findById.mockResolvedValue(conversation);
    conversationsService.findParticipant.mockImplementation(
      (_conversationId: number, fanId: number) =>
        Promise.resolve(conversation.participants.find((participant) => participant.fan.id === fanId)),
    );
    friendRequestsService.areFriends.mockResolvedValue(true);

    const result = await service.send(10, { recipientFanId: 2, content: 'Hola' });

    expect(result.id).toBe(99);
    expect(conversationsService.activateForFriends).toHaveBeenCalledWith(5);
    expect(domainEvents.emit).toHaveBeenCalledWith(
      CHAT_EVENTS.MESSAGE_CREATED,
      expect.objectContaining({ senderFanId: 1, recipientFanId: 2 }),
    );
    expect(chatNotificationsService.notifyNewMessage).not.toHaveBeenCalled();
  });

  it('rechaza mensajes de desconocidos si el receptor no los permite', async () => {
    fansService.findActiveByIdOrFail.mockResolvedValue(
      Object.assign(new Fan(), { ...RECIPIENT, allowStrangerMessages: false }),
    );

    await expect(service.send(10, { recipientFanId: 2, content: 'Hola' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(messagesRepository.save).not.toHaveBeenCalled();
  });

  it('aplica el límite de 5 solicitudes pendientes a desconocidos', async () => {
    conversationsService.countPendingStrangerRequests.mockResolvedValue(MAX_PENDING_STRANGER_REQUESTS);

    await expect(service.send(10, { recipientFanId: 2, content: 'Hola' })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(conversationsService.findOrCreateDirect).not.toHaveBeenCalled();
  });

  it('crea una solicitud para un desconocido y avisa por correo si está desconectado', async () => {
    const conversation = buildConversation(
      ConversationParticipantStatus.ACTIVE,
      ConversationParticipantStatus.REQUESTED,
    );
    conversationsService.findOrCreateDirect.mockResolvedValue(conversation);
    presenceService.isOnline.mockReturnValue(false);

    await service.send(10, { recipientFanId: 2, content: 'Hola' });

    expect(conversationsService.findOrCreateDirect).toHaveBeenCalledWith(
      SENDER,
      RECIPIENT,
      ConversationParticipantStatus.REQUESTED,
    );
    expect(chatNotificationsService.notifyNewMessage).toHaveBeenCalledWith(
      expect.objectContaining({ recipientFanId: 2, isRequest: true }),
    );
  });

  it('no permite escribir si el receptor rechazó la conversación', async () => {
    const conversation = buildConversation(
      ConversationParticipantStatus.ACTIVE,
      ConversationParticipantStatus.DECLINED,
    );
    conversationsService.findByPairKey.mockResolvedValue(conversation);
    conversationsService.findParticipant.mockImplementation(
      (_conversationId: number, fanId: number) =>
        Promise.resolve(conversation.participants.find((participant) => participant.fan.id === fanId)),
    );

    await expect(service.send(10, { recipientFanId: 2, content: 'Hola' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(messagesRepository.save).not.toHaveBeenCalled();
  });

  it('permite iniciar una nueva solicitud si el remitente había rechazado antes', async () => {
    const conversation = buildConversation(
      ConversationParticipantStatus.DECLINED,
      ConversationParticipantStatus.ACTIVE,
    );
    conversationsService.findByPairKey.mockResolvedValue(conversation);
    conversationsService.findById.mockResolvedValue(conversation);
    conversationsService.findParticipant.mockImplementation(
      (_conversationId: number, fanId: number) =>
        Promise.resolve(conversation.participants.find((participant) => participant.fan.id === fanId)),
    );
    presenceService.isOnline.mockReturnValue(false);

    await service.send(10, { recipientFanId: 2, content: 'Hola de nuevo' });

    expect(conversationsService.resetForNewRequest).toHaveBeenCalledWith(5, 1, 2);
    expect(chatNotificationsService.notifyNewMessage).toHaveBeenCalledWith(
      expect.objectContaining({ isRequest: true }),
    );
  });
});
