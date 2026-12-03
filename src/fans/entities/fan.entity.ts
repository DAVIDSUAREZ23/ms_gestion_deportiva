import { Column, CreateDateColumn, Entity, JoinColumn, OneToMany, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Person } from '../../persons/entities/person.entity';
import { FanTeam } from './fan-team.entity';

// Hincha: perfil hijo de Persona (herencia). La persona (usuario, correo, teléfono) vive en la tabla padre;
// aquí solo van los datos propios de ser hincha.
@Entity('fans')
export class Fan {
  @PrimaryGeneratedColumn()
  id!: number;

  // Se carga siempre: de la persona salen el usuario dueño del perfil, el correo y el teléfono
  @OneToOne(() => Person, (person) => person.fan, { eager: true, nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'person_id' })
  person!: Person;

  @Column({ name: 'display_name', length: 100 })
  displayName!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city!: string | null;

  @Column({ default: true })
  active!: boolean;

  // Si es falso, solo sus amigos pueden iniciar o continuar conversaciones con él
  @Column({ name: 'allow_stranger_messages', default: true })
  allowStrangerMessages!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @OneToMany(() => FanTeam, (fanTeam) => fanTeam.fan)
  followedTeams!: FanTeam[];
}
