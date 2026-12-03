import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Sport } from '../../sports/entities/sport.entity';

// Pelota (HU-GC-09): balón concreto que se usa en un partido y cuya posición se sigue en la pizarra
@Entity('balls')
export class Ball {
  @PrimaryGeneratedColumn()
  id!: number;

  // Código con el que se identifica la pelota, p. ej. BAL-001
  @Column({ length: 30, unique: true })
  code!: string;

  @Column({ type: 'varchar', length: 60, nullable: true })
  brand!: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  model!: string | null;

  // Deporte para el que sirve: solo se puede usar en partidos de ese deporte
  @ManyToOne(() => Sport, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'sport_id' })
  sport!: Sport;

  @Column({ default: true })
  active!: boolean;
}
