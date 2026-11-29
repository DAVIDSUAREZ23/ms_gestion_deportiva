import { Injectable } from '@nestjs/common';
import { ConversationParticipantResponseDto } from '../dto/conversation-participant-response.dto';
import { ConversationParticipant } from '../entities/conversation-participant.entity';

@Injectable()
export class ConversationParticipantMapper {
  toResponseDto(participant: ConversationParticipant): ConversationParticipantResponseDto {
    return {
      id: participant.id,
      conversationId: participant.conversation.id,
      fanId: participant.fan.id,
      status: participant.status,
      lastReadAt: participant.lastReadAt?.toISOString() ?? null,
    };
  }
}
