import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConversationParticipantsModule } from '../conversation-participants/conversation-participants.module';
import { FansModule } from '../fans/fans.module';
import { PresenceModule } from '../presence/presence.module';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './conversations.service';
import { Conversation } from './entities/conversation.entity';
import { ConversationMapper } from './mappers/conversation.mapper';
import { ConversationsRepository } from './repositories/conversations.repository';

@Module({
  imports: [
    TypeOrmModule.forFeature([Conversation]),
    FansModule,
    ConversationParticipantsModule,
    PresenceModule,
  ],
  controllers: [ConversationsController],
  providers: [ConversationsRepository, ConversationsService, ConversationMapper],
  exports: [ConversationsService],
})
export class ConversationsModule {}
