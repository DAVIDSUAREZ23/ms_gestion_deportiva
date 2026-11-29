import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ConversationParticipant } from '../../conversation-participants/entities/conversation-participant.entity';
import { Fan } from '../../fans/entities/fan.entity';
import { Message } from '../../messages/entities/message.entity';

export enum ConversationType {
  DIRECT = 'DIRECT',
}

// Conversación directa entre dos aficionados. pairKey evita duplicados para el mismo par.
@Entity('conversations')
@Index('uk_conversations_pair', ['pairKey'], { unique: true })
export class Conversation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'enum', enum: ConversationType, default: ConversationType.DIRECT })
  type!: ConversationType;

  @Column({ name: 'pair_key', length: 41 })
  pairKey!: string;

  @ManyToOne(() => Fan, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'initiated_by_fan_id' })
  initiatedBy!: Fan;

  @Column({ name: 'last_message_at', type: 'datetime', nullable: true })
  lastMessageAt!: Date | null;

  @Column({ name: 'last_message_preview', type: 'varchar', length: 255, nullable: true })
  lastMessagePreview!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @OneToMany(() => ConversationParticipant, (participant) => participant.conversation)
  participants!: ConversationParticipant[];

  @OneToMany(() => Message, (message) => message.conversation)
  messages!: Message[];
}
