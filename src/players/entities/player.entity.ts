import { Column, Entity, JoinColumn, OneToMany, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Person } from '../../persons/entities/person.entity';
import { PlayerContract } from '../../player-contracts/entities/player-contract.entity';
import { PlayerSkill } from '../../player-skills/entities/player-skill.entity';

// Jugador: perfil hijo de Persona (herencia). Aquí solo van los datos propios de jugar;
// documento, nombres, nacimiento, correo y teléfono son de la Persona.
@Entity('players')
export class Player {
  @PrimaryGeneratedColumn()
  id!: number;

  // Se carga siempre: el jugador no tiene sentido sin los datos de su persona
  @OneToOne(() => Person, (person) => person.player, { eager: true, nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'person_id' })
  person!: Person;

  @Column({ type: 'varchar', length: 50, nullable: true })
  position!: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  nationality!: string | null;

  @Column({ default: true })
  active!: boolean;

  @OneToMany(() => PlayerContract, (contract) => contract.player)
  contracts!: PlayerContract[];

  @OneToMany(() => PlayerSkill, (playerSkill) => playerSkill.player)
  playerSkills!: PlayerSkill[];
}
