import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Ball } from '../../balls/entities/ball.entity';
import { DecimalTransformer } from '../../common/transformers/decimal.transformer';
import { Match } from '../../matches/entities/match.entity';
import { Player } from '../../players/entities/player.entity';

// A quién pertenece una posición registrada
export enum TrackingTarget {
  PLAYER = 'PLAYER',
  BALL = 'BALL',
}

// Posición espacial de un jugador o de la pelota en un instante del partido.
// x e y van de 0 a 100: porcentaje del largo y del ancho del campo, sin importar el deporte.
@Entity('match_positions')
@Index('idx_match_positions_match', ['match', 'id'])
export class TrackedPosition {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Match, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'match_id' })
  match!: Match;

  @Column({ type: 'enum', enum: TrackingTarget })
  target!: TrackingTarget;

  // Solo cuando target = PLAYER
  @ManyToOne(() => Player, { nullable: true, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'player_id' })
  player!: Player | null;

  // Solo cuando target = BALL
  @ManyToOne(() => Ball, { nullable: true, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'ball_id' })
  ball!: Ball | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, transformer: DecimalTransformer })
  x!: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, transformer: DecimalTransformer })
  y!: number;

  @CreateDateColumn({ name: 'recorded_at', type: 'datetime', precision: 3 })
  recordedAt!: Date;
}
