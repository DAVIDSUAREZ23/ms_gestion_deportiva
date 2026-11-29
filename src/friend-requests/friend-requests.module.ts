import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConversationsModule } from '../conversations/conversations.module';
import { FanBlocksModule } from '../fan-blocks/fan-blocks.module';
import { FansModule } from '../fans/fans.module';
import { PresenceModule } from '../presence/presence.module';
import { FriendRequest } from './entities/friend-request.entity';
import { FriendRequestsController } from './friend-requests.controller';
import { FriendRequestsService } from './friend-requests.service';
import { FriendRequestMapper } from './mappers/friend-request.mapper';
import { FriendRequestsRepository } from './repositories/friend-requests.repository';

@Module({
  imports: [
    TypeOrmModule.forFeature([FriendRequest]),
    FansModule,
    FanBlocksModule,
    PresenceModule,
    ConversationsModule,
  ],
  controllers: [FriendRequestsController],
  providers: [FriendRequestsRepository, FriendRequestsService, FriendRequestMapper],
  exports: [FriendRequestsService],
})
export class FriendRequestsModule {}
