import { Injectable } from '@nestjs/common';
import { ConversationParticipantStatus } from './entities/conversation-participant.entity';
import { ConversationParticipantMapper } from './mappers/conversation-participant.mapper';
import { ConversationParticipantsRepository } from './repositories/conversation-participants.repository';

@Injectable()
export class ConversationParticipantsService {
  constructor(
    private readonly participantsRepository: ConversationParticipantsRepository,
    private readonly participantMapper: ConversationParticipantMapper,
  ) {}

  findByConversationAndFan(conversationId: number, fanId: number) {
    return this.participantsRepository.findByConversationAndFan(conversationId, fanId);
  }

  findByConversation(conversationId: number) {
    return this.participantsRepository.findByConversation(conversationId);
  }

  findOther(conversationId: number, fanId: number) {
    return this.participantsRepository.findOther(conversationId, fanId);
  }

  updateStatus(conversationId: number, fanId: number, status: ConversationParticipantStatus) {
    return this.participantsRepository.updateStatus(conversationId, fanId, status);
  }

  save(participant: Parameters<ConversationParticipantsRepository['save']>[0]) {
    return this.participantsRepository.save(participant);
  }

  toResponseDto(participant: Parameters<ConversationParticipantMapper['toResponseDto']>[0]) {
    return this.participantMapper.toResponseDto(participant);
  }
}
