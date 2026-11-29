import { Column, Entity, JoinColumn, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Fan } from '../../fans/entities/fan.entity';

// Última vez que el aficionado estuvo conectado. El estado "en línea" se calcula con los sockets activos.
@Entity('fan_presences')
export class FanPresence {
  @PrimaryGeneratedColumn()
  id!: number;

  @OneToOne(() => Fan, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'fan_id' })
  fan!: Fan;

  @Column({ name: 'last_seen_at', type: 'datetime', nullable: true })
  lastSeenAt!: Date | null;
}
