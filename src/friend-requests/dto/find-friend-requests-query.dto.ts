import { IsEnum, IsOptional } from 'class-validator';
import { FriendRequestStatus } from '../entities/friend-request.entity';

// Por defecto se listan las solicitudes pendientes
export class FindFriendRequestsQueryDto {
  @IsOptional()
  @IsEnum(FriendRequestStatus, {
    message: 'El estado debe ser PENDING, ACCEPTED, REJECTED o CANCELLED',
  })
  status?: FriendRequestStatus;
}
