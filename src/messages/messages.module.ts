import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConversationsModule } from '../conversations/conversations.module';
import { FanBlocksModule } from '../fan-blocks/fan-blocks.module';
import { FansModule } from '../fans/fans.module';
import { FriendRequestsModule } from '../friend-requests/friend-requests.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PresenceModule } from '../presence/presence.module';
import { Message } from './entities/message.entity';
import { MessageMapper } from './mappers/message.mapper';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';
import { MessagesRepository } from './repositories/messages.repository';

@Module({
  imports: [
    TypeOrmModule.forFeature([Message]),
    ConversationsModule,
    FansModule,
    FriendRequestsModule,
    FanBlocksModule,
    PresenceModule,
    NotificationsModule,
  ],
  controllers: [MessagesController],
  providers: [MessagesRepository, MessagesService, MessageMapper],
  exports: [MessagesService],
})
export class MessagesModule {}
