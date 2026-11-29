import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ConversationParticipantStatus } from '../../conversation-participants/entities/conversation-participant.entity';
import { Conversation } from '../entities/conversation.entity';

@Injectable()
export class ConversationsRepository {
  constructor(
    @InjectRepository(Conversation) private readonly repository: Repository<Conversation>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  findById(id: number): Promise<Conversation | null> {
    return this.repository.findOne({
      where: { id },
      relations: { initiatedBy: true, participants: { fan: true } },
    });
  }

  findByPairKey(pairKey: string): Promise<Conversation | null> {
    return this.repository.findOne({
      where: { pairKey },
      relations: { initiatedBy: true, participants: { fan: true } },
    });
  }

  findForFan(fanId: number): Promise<Conversation[]> {
    return this.repository
      .createQueryBuilder('conversation')
      .leftJoinAndSelect('conversation.participants', 'participant')
      .leftJoinAndSelect('participant.fan', 'fan')
      .leftJoinAndSelect('conversation.initiatedBy', 'initiatedBy')
      .where((qb) => {
        const subQuery = qb
          .subQuery()
          .select('1')
          .from('conversation_participants', 'membership')
          .where('membership.conversation_id = conversation.id')
          .andWhere('membership.fan_id = :fanId')
          .andWhere('membership.status IN (:...visibleStatuses)')
          .getQuery();
        return `EXISTS (${subQuery})`;
      })
      .setParameters({
        fanId,
        // Las conversaciones rechazadas o bloqueadas no aparecen en la bandeja
        visibleStatuses: [
          ConversationParticipantStatus.ACTIVE,
          ConversationParticipantStatus.REQUESTED,
        ],
      })
      .orderBy('conversation.lastMessageAt', 'DESC')
      .addOrderBy('conversation.id', 'DESC')
      .getMany();
  }

  findRequestsForFan(fanId: number): Promise<Conversation[]> {
    return this.repository
      .createQueryBuilder('conversation')
      .leftJoinAndSelect('conversation.participants', 'participant')
      .leftJoinAndSelect('participant.fan', 'fan')
      .leftJoinAndSelect('conversation.initiatedBy', 'initiatedBy')
      .where((qb) => {
        const subQuery = qb
          .subQuery()
          .select('1')
          .from('conversation_participants', 'membership')
          .where('membership.conversation_id = conversation.id')
          .andWhere('membership.fan_id = :fanId')
          .andWhere('membership.status = :requested')
          .getQuery();
        return `EXISTS (${subQuery})`;
      })
      .setParameters({ fanId, requested: ConversationParticipantStatus.REQUESTED })
      .orderBy('conversation.lastMessageAt', 'DESC')
      .addOrderBy('conversation.id', 'DESC')
      .getMany();
  }

  // Solicitudes de mensaje pendientes que un aficionado envió a desconocidos.
  async countPendingStrangerRequests(senderFanId: number): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT COUNT(*) AS total
       FROM conversations c
       INNER JOIN conversation_participants sender
         ON sender.conversation_id = c.id AND sender.fan_id = ? AND sender.status = ?
       INNER JOIN conversation_participants recipient
         ON recipient.conversation_id = c.id AND recipient.status = ?
       WHERE c.initiated_by_fan_id = ?`,
      [
        senderFanId,
        ConversationParticipantStatus.ACTIVE,
        ConversationParticipantStatus.REQUESTED,
        senderFanId,
      ],
    );
    return Number((rows as { total: string }[])[0]?.total ?? 0);
  }

  save(conversation: Conversation): Promise<Conversation> {
    return this.repository.save(conversation);
  }

  async updateLastMessage(conversationId: number, preview: string, sentAt: Date): Promise<void> {
    await this.repository.update(conversationId, {
      lastMessageAt: sentAt,
      lastMessagePreview: preview.slice(0, 255),
    });
  }

  async countUnread(conversationId: number, fanId: number, lastReadAt: Date | null): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT COUNT(*) AS total
       FROM messages
       WHERE conversation_id = ? AND sender_fan_id <> ?
       ${lastReadAt ? 'AND created_at > ?' : ''}`,
      lastReadAt ? [conversationId, fanId, lastReadAt] : [conversationId, fanId],
    );
    return Number((rows as { total: string }[])[0]?.total ?? 0);
  }
}
