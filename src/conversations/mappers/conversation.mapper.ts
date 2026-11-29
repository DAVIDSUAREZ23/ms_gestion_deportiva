import { Injectable } from '@nestjs/common';
import { ConversationParticipantStatus } from '../../conversation-participants/entities/conversation-participant.entity';
import { FanPublicDto } from '../../fans/dto/fan-public.dto';
import { ConversationSummaryDto } from '../dto/conversation-response.dto';
import { Conversation } from '../entities/conversation.entity';

@Injectable()
export class ConversationMapper {
  toSummaryDto(
    conversation: Conversation,
    status: ConversationParticipantStatus,
    otherFan: FanPublicDto,
    unreadCount: number,
  ): ConversationSummaryDto {
    return {
      id: conversation.id,
      type: conversation.type,
      status,
      otherFan,
      lastMessageAt: conversation.lastMessageAt?.toISOString() ?? null,
      lastMessagePreview: conversation.lastMessagePreview,
      unreadCount,
    };
  }
}
