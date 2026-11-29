import { Injectable } from '@nestjs/common';
import { MessageResponseDto } from '../dto/message-response.dto';
import { Message } from '../entities/message.entity';

@Injectable()
export class MessageMapper {
  toResponseDto(message: Message): MessageResponseDto {
    return {
      id: message.id,
      conversationId: message.conversation.id,
      senderFanId: message.sender.id,
      senderName: message.sender.displayName,
      content: message.content,
      type: message.type,
      createdAt: (message.createdAt ?? new Date()).toISOString(),
    };
  }
}
