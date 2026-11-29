import { CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Fan } from '../../fans/entities/fan.entity';

// Bloqueo de un aficionado hacia otro. La dirección importa: A puede bloquear a B sin que B bloquee a A.
@Entity('fan_blocks')
@Index('uk_fan_block', ['blocker', 'blocked'], { unique: true })
export class FanBlock {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Fan, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocker_fan_id' })
  blocker!: Fan;

  @ManyToOne(() => Fan, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocked_fan_id' })
  blocked!: Fan;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;
}
