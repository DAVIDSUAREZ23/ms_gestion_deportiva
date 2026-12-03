import { BadRequestException, ConflictException } from '@nestjs/common';
import { asRepository, createRepositoryMock, RepositoryMock } from '../common/testing/repository.mock';
import { Fan } from '../fans/entities/fan.entity';
import { Person } from '../persons/entities/person.entity';
import { PlayerContract } from '../player-contracts/entities/player-contract.entity';
import { PlayerSkill } from '../player-skills/entities/player-skill.entity';
import { CreatePlayerDto } from './dto/create-player.dto';
import { Player } from './entities/player.entity';
import { PlayerMapper } from './mappers/player.mapper';
import { PlayersService } from './players.service';

const VALID_PLAYER: CreatePlayerDto = {
  documentNumber: '1053000111',
  firstName: 'Ana',
  lastName: 'Gómez',
  birthDate: '2000-05-10',
  position: 'Delantera',
};

function person(overrides: Partial<Person> = {}): Person {
  return Object.assign(new Person(), {
    id: 3,
    userId: null,
    documentNumber: VALID_PLAYER.documentNumber,
    firstName: 'Ana',
    lastName: 'Gómez',
    birthDate: '2000-05-10',
    email: null,
    phone: null,
    ...overrides,
  });
}

describe('PlayersService (HU-GD-04, herencia Persona → Jugador)', () => {
  let playersRepository: RepositoryMock<Player>;
  let personsRepository: RepositoryMock<Person>;
  let contractsRepository: RepositoryMock<PlayerContract>;
  let playerSkillsRepository: RepositoryMock<PlayerSkill>;
  let service: PlayersService;

  beforeEach(() => {
    playersRepository = createRepositoryMock<Player>();
    personsRepository = createRepositoryMock<Person>();
    personsRepository.findOne.mockResolvedValue(null);
    contractsRepository = createRepositoryMock<PlayerContract>();
    playerSkillsRepository = createRepositoryMock<PlayerSkill>();
    service = new PlayersService(
      asRepository(playersRepository),
      asRepository(personsRepository),
      asRepository(contractsRepository),
      asRepository(playerSkillsRepository),
      new PlayerMapper(),
    );
  });

  it('create guarda los datos comunes en la persona y los propios en el jugador', async () => {
    const result = await service.create(VALID_PLAYER);

    const savedPerson = personsRepository.save.mock.calls[0][0] as Person;
    const savedPlayer = playersRepository.save.mock.calls[0][0] as Player;
    expect(savedPerson.documentNumber).toBe('1053000111');
    expect(savedPerson.userId).toBeNull();
    expect(savedPlayer.position).toBe('Delantera');
    expect(savedPlayer.person.documentNumber).toBe('1053000111');
    expect(result.fullName).toBe('Ana Gómez');
  });

  it('create con el documento de una persona que ya es hincha la reutiliza (hincha y jugador a la vez)', async () => {
    const fanPerson = person({ id: 9, userId: 70, fan: Object.assign(new Fan(), { id: 4 }), player: null });
    personsRepository.findOne.mockResolvedValue(fanPerson);

    const result = await service.create(VALID_PLAYER);

    expect(personsRepository.save).not.toHaveBeenCalled();
    expect((playersRepository.save.mock.calls[0][0] as Player).person).toBe(fanPerson);
    expect(result.personId).toBe(9);
    expect(result.hasAccount).toBe(true);
  });

  it('create con el documento de alguien que ya es jugador responde conflicto', async () => {
    personsRepository.findOne.mockResolvedValue(person({ player: Object.assign(new Player(), { id: 1 }) }));

    await expect(service.create(VALID_PLAYER)).rejects.toThrow(ConflictException);
  });

  it('create con fecha de nacimiento futura responde solicitud inválida', async () => {
    await expect(service.create({ ...VALID_PLAYER, birthDate: '2999-01-01' })).rejects.toThrow(BadRequestException);
    expect(playersRepository.save).not.toHaveBeenCalled();
  });

  it('remove con habilidades asignadas responde conflicto y no elimina', async () => {
    playersRepository.findOneBy.mockResolvedValue(Object.assign(new Player(), { id: 1, person: person() }));
    playerSkillsRepository.existsBy.mockResolvedValue(true);

    await expect(service.remove(1)).rejects.toThrow(ConflictException);
    expect(playersRepository.remove).not.toHaveBeenCalled();
  });

  it('remove conserva la persona si es hincha o tiene cuenta', async () => {
    const owner = person({ userId: 70 });
    playersRepository.findOneBy.mockResolvedValue(Object.assign(new Player(), { id: 1, person: owner }));
    personsRepository.findOne.mockResolvedValue(owner);

    await service.remove(1);

    expect(playersRepository.remove).toHaveBeenCalled();
    expect(personsRepository.remove).not.toHaveBeenCalled();
  });
});
