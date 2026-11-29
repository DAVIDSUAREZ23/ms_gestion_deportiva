import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { Fan } from '../../fans/entities/fan.entity';

export enum ConversationParticipantStatus {
  ACTIVE = 'ACTIVE',
  REQUESTED = 'REQUESTED',
  DECLINED = 'DECLINED',
  BLOCKED = 'BLOCKED',
}

// Estado de un aficionado dentro de una conversación: ACTIVE puede chatear; REQUESTED debe aceptar.
@Entity('conversation_participants')
@Index('uk_conversation_participant', ['conversation', 'fan'], { unique: true })
@Index('idx_conversation_participants_fan_status', ['fan', 'status'])
export class ConversationParticipant {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Conversation, (conversation) => conversation.participants, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conversation_id' })
  conversation!: Conversation;

  @ManyToOne(() => Fan, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'fan_id' })
  fan!: Fan;

  @Column({ type: 'enum', enum: ConversationParticipantStatus })
  status!: ConversationParticipantStatus;

  @CreateDateColumn({ name: 'joined_at', type: 'datetime' })
  joinedAt!: Date;

  @Column({ name: 'last_read_at', type: 'datetime', nullable: true })
  lastReadAt!: Date | null;
}
