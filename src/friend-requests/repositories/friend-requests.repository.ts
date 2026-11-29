import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Fan } from '../../fans/entities/fan.entity';
import { FriendRequest, FriendRequestStatus } from '../entities/friend-request.entity';

@Injectable()
export class FriendRequestsRepository {
  constructor(@InjectRepository(FriendRequest) private readonly repository: Repository<FriendRequest>) {}

  findById(id: number): Promise<FriendRequest | null> {
    return this.repository.findOne({
      where: { id },
      relations: { requester: true, addressee: true },
    });
  }

  findPendingBetween(fanAId: number, fanBId: number): Promise<FriendRequest | null> {
    return this.repository.findOne({
      where: [
        { requester: { id: fanAId }, addressee: { id: fanBId }, status: FriendRequestStatus.PENDING },
        { requester: { id: fanBId }, addressee: { id: fanAId }, status: FriendRequestStatus.PENDING },
      ],
      relations: { requester: true, addressee: true },
    });
  }

  areFriends(fanAId: number, fanBId: number): Promise<boolean> {
    return this.repository.exists({
      where: [
        { requester: { id: fanAId }, addressee: { id: fanBId }, status: FriendRequestStatus.ACCEPTED },
        { requester: { id: fanBId }, addressee: { id: fanAId }, status: FriendRequestStatus.ACCEPTED },
      ],
    });
  }

  findReceived(fanId: number, status: FriendRequestStatus): Promise<FriendRequest[]> {
    return this.repository.find({
      where: { addressee: { id: fanId }, status },
      relations: { requester: true, addressee: true },
      order: { createdAt: 'DESC' },
    });
  }

  findSent(fanId: number, status: FriendRequestStatus): Promise<FriendRequest[]> {
    return this.repository.find({
      where: { requester: { id: fanId }, status },
      relations: { requester: true, addressee: true },
      order: { createdAt: 'DESC' },
    });
  }

  findFriends(fanId: number): Promise<FriendRequest[]> {
    return this.repository.find({
      where: [
        { requester: { id: fanId }, status: FriendRequestStatus.ACCEPTED },
        { addressee: { id: fanId }, status: FriendRequestStatus.ACCEPTED },
      ],
      relations: { requester: true, addressee: true },
    });
  }

  async findFriendIds(fanId: number): Promise<number[]> {
    const requests = await this.findFriends(fanId);
    return [...new Set(requests.map((request) => this.otherFan(request, fanId).id))];
  }

  save(request: FriendRequest): Promise<FriendRequest> {
    return this.repository.save(request);
  }

  otherFan(request: FriendRequest, fanId: number): Fan {
    return request.requester.id === fanId ? request.addressee : request.requester;
  }
}
