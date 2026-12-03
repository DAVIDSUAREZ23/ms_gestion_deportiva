import { Column, CreateDateColumn, Entity, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Fan } from '../../fans/entities/fan.entity';
import { Player } from '../../players/entities/player.entity';

// Persona: clase padre de la herencia. Guarda los datos comunes de quien usa la plataforma y sus "hijos"
// son los perfiles Hincha (Fan) y Jugador (Player), cada uno en su propia tabla apuntando a esta.
// Una misma persona puede ser hincha y jugador a la vez (p. ej. un jugador del Once Caldas que también es su hincha).
@Entity('persons')
export class Person {
  @PrimaryGeneratedColumn()
  id!: number;

  // Usuario del ms de seguridad (claim "sub" del JWT). Null para jugadores que el administrador
  // registró y que todavía no tienen cuenta; cuando la persona se registra con su documento, se enlaza.
  @Column({ name: 'user_id', type: 'int', nullable: true, unique: true })
  userId!: number | null;

  @Column({ name: 'document_number', type: 'varchar', length: 20, nullable: true, unique: true })
  documentNumber!: string | null;

  @Column({ name: 'first_name', length: 80 })
  firstName!: string;

  @Column({ name: 'last_name', length: 80, default: '' })
  lastName!: string;

  @Column({ name: 'birth_date', type: 'date', nullable: true })
  birthDate!: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  email!: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  // Perfiles hijos (cada uno opcional)
  @OneToOne(() => Fan, (fan) => fan.person)
  fan?: Fan | null;

  @OneToOne(() => Player, (player) => player.person)
  player?: Player | null;
}

export function fullNameOf(person: Pick<Person, 'firstName' | 'lastName'>): string {
  return `${person.firstName} ${person.lastName}`.trim();
}
