import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { asRepository, createRepositoryMock, RepositoryMock } from '../common/testing/repository.mock';
import { fanWith, playerWith } from '../common/testing/person.fixtures';
import { Fan } from '../fans/entities/fan.entity';
import { FansService } from '../fans/fans.service';
import { FanMapper } from '../fans/mappers/fan.mapper';
import { Player } from '../players/entities/player.entity';
import { PlayerMapper } from '../players/mappers/player.mapper';
import { TeamMapper } from '../teams/mappers/team.mapper';
import { Person } from './entities/person.entity';
import { PersonMapper } from './mappers/person.mapper';
import { PersonsService } from './persons.service';

const DAYRO = { firstName: 'Dayro', lastName: 'Moreno', email: 'dayro@correo.com', documentNumber: '1053111222', birthDate: '1985-09-16' };

function person(overrides: Partial<Person> = {}): Person {
  return Object.assign(new Person(), { id: 5, userId: 70, phone: null, ...DAYRO, ...overrides });
}

describe('PersonsService (herencia Persona → Hincha / Jugador)', () => {
  let persons: RepositoryMock<Person>;
  let fans: RepositoryMock<Fan>;
  let players: RepositoryMock<Player>;
  let fansService: { createForPerson: jest.Mock };
  let service: PersonsService;

  beforeEach(() => {
    persons = createRepositoryMock<Person>();
    persons.findOneBy.mockResolvedValue(null);
    fans = createRepositoryMock<Fan>();
    fans.findOne.mockResolvedValue(null);
    players = createRepositoryMock<Player>();
    players.findOne.mockResolvedValue(null);
    fansService = { createForPerson: jest.fn().mockResolvedValue(undefined) };
    const playerMapper = new PlayerMapper();
    service = new PersonsService(
      asRepository(persons),
      asRepository(fans),
      asRepository(players),
      fansService as unknown as FansService,
      playerMapper,
      new PersonMapper(new FanMapper(new TeamMapper()), playerMapper),
    );
  });

  it('upsertMine crea la persona del usuario que se registró con su correo', async () => {
    const profile = await service.upsertMine(70, DAYRO);

    const saved = persons.save.mock.calls[0][0] as Person;
    expect(saved.userId).toBe(70);
    expect(saved.email).toBe('dayro@correo.com');
    expect(profile.roles).toEqual([]);
  });

  it('upsertMine enlaza la cuenta con el jugador que el administrador ya había registrado con ese documento', async () => {
    const adminCreated = person({ id: 9, userId: null });
    persons.findOneBy.mockImplementation((({ userId, documentNumber }: { userId?: number; documentNumber?: string }) =>
      Promise.resolve(documentNumber === DAYRO.documentNumber ? adminCreated : userId ? null : null)) as never);
    players.findOne.mockResolvedValue(playerWith({ id: 3, person: adminCreated, position: 'Delantero' }));

    const profile = await service.upsertMine(70, DAYRO);

    expect((persons.save.mock.calls[0][0] as Person).id).toBe(9);
    expect(adminCreated.userId).toBe(70);
    expect(profile.roles).toEqual(['JUGADOR']);
  });

  it('upsertMine con un documento de otra cuenta responde conflicto', async () => {
    persons.findOneBy.mockImplementation((({ documentNumber }: { documentNumber?: string }) =>
      Promise.resolve(documentNumber ? person({ id: 9, userId: 99 }) : null)) as never);

    await expect(service.upsertMine(70, DAYRO)).rejects.toThrow(ConflictException);
  });

  it('una persona puede ser jugador y también hincha (caso Dayro Moreno)', async () => {
    const dayro = person();
    persons.findOneBy.mockResolvedValue(dayro);
    players.findOne.mockResolvedValue(playerWith({ id: 3, person: dayro, position: 'Delantero' }));
    fans.findOne.mockResolvedValue(fanWith({ id: 4, person: dayro, displayName: 'Dayro hincha', followedTeams: [] }));

    const profile = await service.becomeFan(70, { displayName: 'Dayro hincha' });

    expect(fansService.createForPerson).toHaveBeenCalledWith(dayro, expect.objectContaining({ displayName: 'Dayro hincha', email: 'dayro@correo.com' }));
    expect(profile.roles).toEqual(['HINCHA', 'JUGADOR']);
    expect(profile.fan?.personId).toBe(profile.player?.personId);
  });

  it('becomePlayer exige documento y fecha de nacimiento en los datos personales', async () => {
    persons.findOneBy.mockResolvedValue(person({ documentNumber: null }));

    await expect(service.becomePlayer(70, { position: 'Volante' })).rejects.toThrow(BadRequestException);
  });

  it('becomePlayer dos veces responde conflicto', async () => {
    persons.findOneBy.mockResolvedValue(person());
    players.existsBy.mockResolvedValue(true);

    await expect(service.becomePlayer(70, {})).rejects.toThrow(ConflictException);
  });

  it('becomePlayer agrega el perfil hijo jugador a la persona', async () => {
    const me = person();
    persons.findOneBy.mockResolvedValue(me);

    await service.becomePlayer(70, { position: 'Volante', nationality: 'Colombia' });

    const saved = players.save.mock.calls[0][0] as Player;
    expect(saved.person).toBe(me);
    expect(saved.position).toBe('Volante');
  });

  it('getMine sin datos personales responde no encontrado', async () => {
    await expect(service.getMine(70)).rejects.toThrow(NotFoundException);
  });
});
