import { ConversationParticipantStatus } from '../../conversation-participants/entities/conversation-participant.entity';
import { FanPublicDto } from '../../fans/dto/fan-public.dto';

// Resumen de una conversación para la bandeja del aficionado
export class ConversationSummaryDto {
  id!: number;
  type!: string;
  status!: ConversationParticipantStatus;
  otherFan!: FanPublicDto;
  lastMessageAt!: string | null;
  lastMessagePreview!: string | null;
  unreadCount!: number;
}

export class ConversationResponseDto extends ConversationSummaryDto {}
