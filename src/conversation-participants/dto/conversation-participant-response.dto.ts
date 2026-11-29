import { ConversationParticipantStatus } from '../entities/conversation-participant.entity';

export class ConversationParticipantResponseDto {
  id!: number;
  conversationId!: number;
  fanId!: number;
  status!: ConversationParticipantStatus;
  lastReadAt!: string | null;
}
