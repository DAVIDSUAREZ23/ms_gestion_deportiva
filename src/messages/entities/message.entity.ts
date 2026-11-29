import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { Fan } from '../../fans/entities/fan.entity';

export enum MessageType {
  TEXT = 'TEXT',
}

// Mensaje persistido de una conversación
@Entity('messages')
@Index('idx_messages_conversation_created', ['conversation', 'createdAt'])
@Index('idx_messages_sender', ['sender'])
export class Message {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Conversation, (conversation) => conversation.messages, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conversation_id' })
  conversation!: Conversation;

  @ManyToOne(() => Fan, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sender_fan_id' })
  sender!: Fan;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'enum', enum: MessageType, default: MessageType.TEXT })
  type!: MessageType;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;
}
