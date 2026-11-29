import { FriendRequestStatus } from '../entities/friend-request.entity';

export class FriendRequestResponseDto {
  id!: number;
  status!: FriendRequestStatus;
  requesterFanId!: number;
  requesterName!: string;
  addresseeFanId!: number;
  addresseeName!: string;
  createdAt!: string;
  respondedAt!: string | null;
}
