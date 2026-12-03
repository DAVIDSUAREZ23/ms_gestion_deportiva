import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Ball } from '../../balls/entities/ball.entity';
import { Match } from '../../matches/entities/match.entity';

// Seguimiento deportivo de un partido (HU-GC-09): qué pelota se usa y cuándo empezó y terminó.
// Terminar el seguimiento solo marca finishedAt: el partido, los jugadores, la pelota y las posiciones se conservan.
@Entity('match_trackings')
export class MatchTracking {
  @PrimaryGeneratedColumn()
  id!: number;

  @OneToOne(() => Match, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'match_id' })
  match!: Match;

  @ManyToOne(() => Ball, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'ball_id' })
  ball!: Ball;

  @CreateDateColumn({ name: 'started_at', type: 'datetime' })
  startedAt!: Date;

  @Column({ name: 'finished_at', type: 'datetime', nullable: true })
  finishedAt!: Date | null;
}
