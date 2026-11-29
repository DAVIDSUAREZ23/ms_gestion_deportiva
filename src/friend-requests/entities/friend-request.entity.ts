import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Fan } from '../../fans/entities/fan.entity';

export enum FriendRequestStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
}

// Solicitud de amistad entre dos aficionados
@Entity('friend_requests')
@Index('idx_friend_requests_requester_status', ['requester', 'status'])
@Index('idx_friend_requests_addressee_status', ['addressee', 'status'])
export class FriendRequest {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Fan, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'requester_fan_id' })
  requester!: Fan;

  @ManyToOne(() => Fan, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'addressee_fan_id' })
  addressee!: Fan;

  @Column({ type: 'enum', enum: FriendRequestStatus, default: FriendRequestStatus.PENDING })
  status!: FriendRequestStatus;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @Column({ name: 'responded_at', type: 'datetime', nullable: true })
  respondedAt!: Date | null;
}
