import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { Message } from '../entities/message.entity';

@Injectable()
export class MessagesRepository {
  constructor(@InjectRepository(Message) private readonly repository: Repository<Message>) {}

  async findPage(conversationId: number, beforeId: number | undefined, limit: number): Promise<Message[]> {
    const messages = await this.repository.find({
      where: {
        conversation: { id: conversationId },
        ...(beforeId !== undefined && { id: LessThan(beforeId) }),
      },
      relations: { conversation: true, sender: true },
      order: { id: 'DESC' },
      take: limit,
    });
    return messages.reverse();
  }

  save(message: Message): Promise<Message> {
    return this.repository.save(message);
  }
}
