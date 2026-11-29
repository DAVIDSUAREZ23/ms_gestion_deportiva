import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CHAT_EVENTS } from '../common/events/chat-events';
import { DomainEventsService } from '../common/events/domain-events.service';
import { ConversationsService } from '../conversations/conversations.service';
import { Fan } from '../fans/entities/fan.entity';
import { FanPublicDto } from '../fans/dto/fan-public.dto';
import { FanMapper } from '../fans/mappers/fan.mapper';
import { FansService } from '../fans/fans.service';
import { PresenceService } from '../presence/presence.service';
import { FanBlocksService } from '../fan-blocks/fan-blocks.service';
import { CreateFriendRequestDto } from './dto/create-friend-request.dto';
import { FindFriendRequestsQueryDto } from './dto/find-friend-requests-query.dto';
import { FriendRequestResponseDto } from './dto/friend-request-response.dto';
import { FriendRequest, FriendRequestStatus } from './entities/friend-request.entity';
import { FriendRequestMapper } from './mappers/friend-request.mapper';
import { FriendRequestsRepository } from './repositories/friend-requests.repository';

@Injectable()
export class FriendRequestsService {
  constructor(
    private readonly friendRequestsRepository: FriendRequestsRepository,
    private readonly fansService: FansService,
    private readonly fanBlocksService: FanBlocksService,
    private readonly conversationsService: ConversationsService,
    private readonly presenceService: PresenceService,
    private readonly fanMapper: FanMapper,
    private readonly friendRequestMapper: FriendRequestMapper,
    private readonly domainEvents: DomainEventsService,
  ) {}

  async send(userId: number, dto: CreateFriendRequestDto): Promise<FriendRequestResponseDto> {
    const requester = await this.fansService.findActiveByUserOrFail(userId);
    if (requester.id === dto.addresseeFanId) {
      throw new BadRequestException('No puedes enviarte una solicitud de amistad a ti mismo');
    }
    const addressee = await this.fansService.findActiveByIdOrFail(dto.addresseeFanId);
    await this.fanBlocksService.ensureNotBlocked(requester.id, addressee.id);

    if (await this.friendRequestsRepository.areFriends(requester.id, addressee.id)) {
      throw new ConflictException('Ya son amigos');
    }
    if (await this.friendRequestsRepository.findPendingBetween(requester.id, addressee.id)) {
      throw new ConflictException('Ya existe una solicitud de amistad pendiente entre ustedes');
    }

    const saved = await this.friendRequestsRepository.save(
      Object.assign(new FriendRequest(), {
        requester,
        addressee,
        status: FriendRequestStatus.PENDING,
      }),
    );
    const response = this.friendRequestMapper.toResponseDto(saved);
    this.domainEvents.emit(CHAT_EVENTS.FRIEND_REQUEST_CREATED, {
      request: response,
      requesterFanId: requester.id,
      addresseeFanId: addressee.id,
    });
    return response;
  }

  async findReceived(userId: number, query: FindFriendRequestsQueryDto): Promise<FriendRequestResponseDto[]> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const requests = await this.friendRequestsRepository.findReceived(
      fan.id,
      query.status ?? FriendRequestStatus.PENDING,
    );
    return requests.map((request) => this.friendRequestMapper.toResponseDto(request));
  }

  async findSent(userId: number, query: FindFriendRequestsQueryDto): Promise<FriendRequestResponseDto[]> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const requests = await this.friendRequestsRepository.findSent(
      fan.id,
      query.status ?? FriendRequestStatus.PENDING,
    );
    return requests.map((request) => this.friendRequestMapper.toResponseDto(request));
  }

  async accept(userId: number, id: number): Promise<FriendRequestResponseDto> {
    return this.respond(userId, id, FriendRequestStatus.ACCEPTED);
  }

  async reject(userId: number, id: number): Promise<FriendRequestResponseDto> {
    return this.respond(userId, id, FriendRequestStatus.REJECTED);
  }

  async cancel(userId: number, id: number): Promise<FriendRequestResponseDto> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const request = await this.findByIdOrFail(id);
    if (request.requester.id !== fan.id) {
      throw new ForbiddenException('Solo quien envió la solicitud puede cancelarla');
    }
    this.ensurePending(request);
    request.status = FriendRequestStatus.CANCELLED;
    request.respondedAt = new Date();
    const saved = await this.friendRequestsRepository.save(request);
    const response = this.friendRequestMapper.toResponseDto(saved);
    this.emitUpdated(response, request.requester.id, request.addressee.id);
    return response;
  }

  async findFriends(userId: number): Promise<FanPublicDto[]> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const [requests, blockedFanIds] = await Promise.all([
      this.friendRequestsRepository.findFriends(fan.id),
      this.fanBlocksService.findBlockedFanIds(fan.id),
    ]);
    const blocked = new Set(blockedFanIds);
    const friends = requests
      .map((request) => this.friendRequestsRepository.otherFan(request, fan.id))
      .filter((friend) => !blocked.has(friend.id));
    friends.sort((a, b) => a.displayName.localeCompare(b.displayName));
    const presences = await this.presenceService.getPresences(friends.map((friend) => friend.id));
    return friends.map((friend) => {
      const presence = presences.get(friend.id);
      return this.fanMapper.toPublicDto(friend, presence?.online ?? false, presence?.lastSeenAt ?? null);
    });
  }

  // Amigos visibles para presencia: se excluyen los bloqueos en cualquier dirección
  async findFriendIds(fanId: number): Promise<number[]> {
    const [friendIds, blockedFanIds] = await Promise.all([
      this.friendRequestsRepository.findFriendIds(fanId),
      this.fanBlocksService.findBlockedFanIds(fanId),
    ]);
    const blocked = new Set(blockedFanIds);
    return friendIds.filter((friendId) => !blocked.has(friendId));
  }

  areFriends(fanAId: number, fanBId: number): Promise<boolean> {
    return this.friendRequestsRepository.areFriends(fanAId, fanBId);
  }

  private async respond(
    userId: number,
    id: number,
    status: FriendRequestStatus.ACCEPTED | FriendRequestStatus.REJECTED,
  ): Promise<FriendRequestResponseDto> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const request = await this.findByIdOrFail(id);
    if (request.addressee.id !== fan.id) {
      throw new ForbiddenException('Solo el destinatario puede responder esta solicitud');
    }
    this.ensurePending(request);
    if (status === FriendRequestStatus.ACCEPTED) {
      await this.fanBlocksService.ensureNotBlocked(request.requester.id, request.addressee.id);
    }
    request.status = status;
    request.respondedAt = new Date();
    const saved = await this.friendRequestsRepository.save(request);

    // Si ya existía una conversación pendiente, ser amigos la habilita de inmediato
    if (status === FriendRequestStatus.ACCEPTED) {
      const conversation = await this.conversationsService.findByPairKey(
        request.requester.id,
        request.addressee.id,
      );
      if (conversation) {
        await this.conversationsService.activateForFriends(conversation.id);
      }
    }

    const response = this.friendRequestMapper.toResponseDto(saved);
    this.emitUpdated(response, request.requester.id, request.addressee.id);
    return response;
  }

  private async findByIdOrFail(id: number): Promise<FriendRequest> {
    const request = await this.friendRequestsRepository.findById(id);
    if (!request) {
      throw new NotFoundException(`Solicitud de amistad con id ${id} no encontrada`);
    }
    return request;
  }

  private ensurePending(request: FriendRequest): void {
    if (request.status !== FriendRequestStatus.PENDING) {
      throw new BadRequestException('La solicitud de amistad ya fue respondida');
    }
  }

  private emitUpdated(
    request: FriendRequestResponseDto,
    requesterFanId: number,
    addresseeFanId: number,
  ): void {
    this.domainEvents.emit(CHAT_EVENTS.FRIEND_REQUEST_UPDATED, {
      request,
      requesterFanId,
      addresseeFanId,
    });
  }
}
