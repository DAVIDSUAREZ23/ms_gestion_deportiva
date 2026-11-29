import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import {
  ConversationParticipant,
  ConversationParticipantStatus,
} from '../entities/conversation-participant.entity';

@Injectable()
export class ConversationParticipantsRepository {
  constructor(
    @InjectRepository(ConversationParticipant)
    private readonly repository: Repository<ConversationParticipant>,
  ) {}

  findByConversationAndFan(conversationId: number, fanId: number): Promise<ConversationParticipant | null> {
    return this.repository.findOne({
      where: { conversation: { id: conversationId }, fan: { id: fanId } },
      relations: { fan: true, conversation: true },
    });
  }

  findByConversation(conversationId: number): Promise<ConversationParticipant[]> {
    return this.repository.find({
      where: { conversation: { id: conversationId } },
      relations: { fan: true },
    });
  }

  findOther(conversationId: number, fanId: number): Promise<ConversationParticipant | null> {
    return this.repository.findOne({
      where: { conversation: { id: conversationId }, fan: { id: Not(fanId) } },
      relations: { fan: true },
    });
  }

  save(participant: ConversationParticipant): Promise<ConversationParticipant> {
    return this.repository.save(participant);
  }

  async updateStatus(
    conversationId: number,
    fanId: number,
    status: ConversationParticipantStatus,
  ): Promise<ConversationParticipant | null> {
    const participant = await this.findByConversationAndFan(conversationId, fanId);
    if (!participant) return null;
    participant.status = status;
    return this.repository.save(participant);
  }
}
