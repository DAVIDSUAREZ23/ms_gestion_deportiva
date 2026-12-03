import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Match } from '../../matches/entities/match.entity';

// Escenario deportivo donde se disputan los partidos.
// Un escenario puede contener otros: un coliseo múltiple se divide en canchas de tenis, baloncesto y futsal.
@Entity('venues')
export class Venue {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ length: 120, unique: true })
  name!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city!: string | null;

  // Dirección o referencia para ubicar el escenario
  @Column({ type: 'varchar', length: 200, nullable: true })
  address!: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description!: string | null;

  @Column({ type: 'int', nullable: true })
  capacity!: number | null;

  @Column({ default: true })
  active!: boolean;

  @Column({ name: 'parent_id', type: 'int', nullable: true })
  parentId!: number | null;

  // Escenario que lo contiene (null si es un escenario principal)
  @ManyToOne(() => Venue, (venue) => venue.subVenues, { nullable: true, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'parent_id' })
  parent!: Venue | null;

  @OneToMany(() => Venue, (venue) => venue.parent)
  subVenues!: Venue[];

  @OneToMany(() => Match, (match) => match.venue)
  matches!: Match[];
}
