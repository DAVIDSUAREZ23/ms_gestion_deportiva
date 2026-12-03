import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { asRepository, createRepositoryMock, RepositoryMock } from '../common/testing/repository.mock';
import { Person } from '../persons/entities/person.entity';
import { PresenceService } from '../presence/presence.service';
import { TeamMapper } from '../teams/mappers/team.mapper';
import { WalletsService } from '../wallets/services/wallets.service';
import { Fan } from './entities/fan.entity';
import { FansService } from './fans.service';
import { FanMapper } from './mappers/fan.mapper';

function buildFan(overrides: Partial<Fan> = {}): Fan {
  return Object.assign(new Fan(), {
    id: 1,
    person: Object.assign(new Person(), { id: 3, userId: 7, firstName: 'Ana', lastName: 'Hincha', email: 'ana@correo.com', phone: null }),
    displayName: 'Ana Hincha',
    city: 'Manizales',
    active: true,
    allowStrangerMessages: true,
    createdAt: new Date('2026-11-01T10:00:00'),
    followedTeams: [],
    ...overrides,
  });
}

describe('FansService (Aficionado)', () => {
  let fansRepository: RepositoryMock<Fan>;
  let personsRepository: RepositoryMock<Person>;
  let walletsService: { createForFan: jest.Mock };
  let service: FansService;

  beforeEach(() => {
    fansRepository = createRepositoryMock<Fan>();
    personsRepository = createRepositoryMock<Person>();
    personsRepository.findOne.mockResolvedValue(null);
    walletsService = { createForFan: jest.fn().mockResolvedValue(undefined) };
    const presenceService = {
      getPresence: jest.fn().mockResolvedValue({ fanId: 1, online: false, lastSeenAt: null }),
      getPresences: jest.fn().mockResolvedValue(new Map()),
    } as unknown as PresenceService;
    service = new FansService(
      asRepository(fansRepository),
      asRepository(personsRepository),
      {} as DataSource,
      new FanMapper(new TeamMapper()),
      walletsService as unknown as WalletsService,
      presenceService,
    );
  });

  it('createMyProfile crea la persona (clase padre) del usuario del token, el hincha y su monedero', async () => {
    fansRepository.findOne.mockResolvedValue(buildFan());

    const profile = await service.createMyProfile(7, { displayName: 'Ana Hincha', email: 'ana@correo.com' });

    const savedPerson = personsRepository.save.mock.calls[0][0] as Person;
    const saved = fansRepository.save.mock.calls[0][0] as Fan;
    expect(savedPerson.userId).toBe(7);
    expect(savedPerson.email).toBe('ana@correo.com');
    expect(saved.person.userId).toBe(7);
    expect(walletsService.createForFan).toHaveBeenCalledWith(1);
    expect(profile.displayName).toBe('Ana Hincha');
  });

  it('createMyProfile reutiliza la persona que ya completó sus datos (p. ej. un jugador que también es hincha)', async () => {
    const player = Object.assign(new Person(), { id: 9, userId: 7, firstName: 'Dayro', lastName: 'Moreno', email: 'dayro@correo.com', fan: null });
    personsRepository.findOne.mockResolvedValue(player);
    fansRepository.findOne.mockResolvedValue(buildFan({ person: player }));

    await service.createMyProfile(7, { displayName: 'Dayro hincha' });

    expect(personsRepository.save).not.toHaveBeenCalled();
    expect((fansRepository.save.mock.calls[0][0] as Fan).person).toBe(player);
  });

  it('createMyProfile de una persona que ya es hincha responde conflicto', async () => {
    personsRepository.findOne.mockResolvedValue(Object.assign(new Person(), { id: 3, userId: 7, fan: buildFan() }));

    await expect(service.createMyProfile(7, { displayName: 'Ana', email: 'ana@correo.com' })).rejects.toThrow(ConflictException);
    expect(fansRepository.save).not.toHaveBeenCalled();
    expect(walletsService.createForFan).not.toHaveBeenCalled();
  });

  it('getMyProfile sin perfil responde no encontrado', async () => {
    fansRepository.findOne.mockResolvedValue(null);

    await expect(service.getMyProfile(7)).rejects.toThrow(NotFoundException);
  });

  it('findActiveByUserOrFail con el perfil desactivado responde solicitud inválida', async () => {
    fansRepository.findOne.mockResolvedValue(buildFan({ active: false }));

    await expect(service.findActiveByUserOrFail(7)).rejects.toThrow(BadRequestException);
  });
});
