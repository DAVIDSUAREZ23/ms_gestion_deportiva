import { MessageType } from '../entities/message.entity';

export class MessageResponseDto {
  id!: number;
  conversationId!: number;
  senderFanId!: number;
  senderName!: string;
  content!: string;
  type!: MessageType;
  createdAt!: string;
}
