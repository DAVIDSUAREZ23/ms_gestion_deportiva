import { Injectable } from '@nestjs/common';
import { FriendRequestResponseDto } from '../dto/friend-request-response.dto';
import { FriendRequest } from '../entities/friend-request.entity';

@Injectable()
export class FriendRequestMapper {
  toResponseDto(request: FriendRequest): FriendRequestResponseDto {
    return {
      id: request.id,
      status: request.status,
      requesterFanId: request.requester.id,
      requesterName: request.requester.displayName,
      addresseeFanId: request.addressee.id,
      addresseeName: request.addressee.displayName,
      createdAt: (request.createdAt ?? new Date()).toISOString(),
      respondedAt: request.respondedAt?.toISOString() ?? null,
    };
  }
}
