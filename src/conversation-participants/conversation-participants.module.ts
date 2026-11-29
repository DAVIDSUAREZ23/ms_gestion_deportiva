import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConversationParticipantsService } from './conversation-participants.service';
import { ConversationParticipant } from './entities/conversation-participant.entity';
import { ConversationParticipantMapper } from './mappers/conversation-participant.mapper';
import { ConversationParticipantsRepository } from './repositories/conversation-participants.repository';

@Module({
  imports: [TypeOrmModule.forFeature([ConversationParticipant])],
  providers: [
    ConversationParticipantsRepository,
    ConversationParticipantsService,
    ConversationParticipantMapper,
  ],
  exports: [ConversationParticipantsService],
})
export class ConversationParticipantsModule {}
