import { BadRequestException, ConflictException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { asRepository, createRepositoryMock, RepositoryMock } from '../common/testing/repository.mock';
import { Match } from '../matches/entities/match.entity';
import { TournamentVenue } from '../tournament-venues/entities/tournament-venue.entity';
import { VenueSection } from '../venue-sections/entities/venue-section.entity';
import { Venue } from './entities/venue.entity';
import { VenueMapper } from './mappers/venue.mapper';
import { VenuesService } from './venues.service';

type CountingMock<T extends object> = RepositoryMock<T> & { countBy: jest.Mock };

function venue(overrides: Partial<Venue> = {}): Venue {
  return Object.assign(new Venue(), {
    id: 1,
    name: 'Coliseo Mayor',
    city: 'Manizales',
    address: 'Cra 23 # 65',
    description: null,
    capacity: 5000,
    active: true,
    parentId: null,
    parent: null,
    subVenues: [],
    ...overrides,
  });
}

function counting<T extends object>(): CountingMock<T> {
  return Object.assign(createRepositoryMock<T>(), { countBy: jest.fn().mockResolvedValue(0) });
}

describe('VenuesService (Escenarios)', () => {
  let venues: CountingMock<Venue>;
  let matches: CountingMock<Match>;
  let tournamentVenues: CountingMock<TournamentVenue>;
  let sections: CountingMock<VenueSection>;
  let service: VenuesService;

  beforeEach(() => {
    venues = counting<Venue>();
    matches = counting<Match>();
    tournamentVenues = counting<TournamentVenue>();
    sections = counting<VenueSection>();
    service = new VenuesService(
      asRepository(venues) as Repository<Venue>,
      asRepository(matches) as Repository<Match>,
      asRepository(tournamentVenues) as Repository<TournamentVenue>,
      asRepository(sections) as Repository<VenueSection>,
      new VenueMapper(),
    );
  });

  it('create registra un escenario dentro de un escenario principal', async () => {
    venues.findOneBy.mockResolvedValue(venue());

    const created = await service.create({ name: 'Cancha de tenis', capacity: 300, parentId: 1 });

    expect(created.parentId).toBe(1);
    expect(created.parentName).toBe('Coliseo Mayor');
  });

  it('create no permite un escenario interno más grande que el principal', async () => {
    venues.findOneBy.mockResolvedValue(venue({ capacity: 1000 }));

    await expect(service.create({ name: 'Cancha', capacity: 2000, parentId: 1 })).rejects.toThrow(BadRequestException);
  });

  it('create no anida un escenario dentro de un escenario interno', async () => {
    venues.findOneBy.mockResolvedValue(venue({ id: 2, name: 'Cancha de futsal', parentId: 1 }));

    await expect(service.create({ name: 'Sub cancha', parentId: 2 })).rejects.toThrow('elige un escenario principal');
  });

  it('create con un nombre repetido responde conflicto', async () => {
    venues.existsBy.mockResolvedValueOnce(true);

    await expect(service.create({ name: 'Coliseo Mayor' })).rejects.toThrow(ConflictException);
  });

  it('update no permite que un escenario quede dentro de sí mismo', async () => {
    venues.findOne.mockResolvedValue(venue());

    await expect(service.update(1, { parentId: 1 })).rejects.toThrow('dentro de sí mismo');
  });

  it('update no mete en otro escenario a uno que tiene escenarios internos', async () => {
    venues.findOne.mockResolvedValue(venue({ subVenues: [venue({ id: 3, name: 'Cancha', parentId: 1 })] }));
    venues.findOneBy.mockResolvedValue(venue({ id: 9, name: 'Estadio' }));

    await expect(service.update(1, { parentId: 9 })).rejects.toThrow('tiene escenarios internos');
  });

  it('findOne devuelve el detalle con sus escenarios internos y su información asociada', async () => {
    venues.findOne.mockResolvedValue(venue({ subVenues: [venue({ id: 3, name: 'Cancha de tenis', parentId: 1 })] }));
    sections.countBy.mockResolvedValue(4);
    tournamentVenues.countBy.mockResolvedValue(1);

    const detail = await service.findOne(1);

    expect(detail.subVenues.map((sub) => sub.name)).toEqual(['Cancha de tenis']);
    expect(detail.sectionsCount).toBe(4);
    expect(detail.tournamentsCount).toBe(1);
    expect(detail.matchesCount).toBe(0);
  });

  it('remove bloquea el borrado si el escenario tiene localidades y lo informa', async () => {
    venues.findOneBy.mockResolvedValue(venue());
    sections.countBy.mockResolvedValue(2);

    await expect(service.remove(1)).rejects.toThrow('localidades');
    expect(venues.remove).not.toHaveBeenCalled();
  });

  it('remove bloquea el borrado si tiene escenarios internos', async () => {
    venues.findOneBy.mockResolvedValue(venue());
    venues.existsBy.mockResolvedValue(true);

    await expect(service.remove(1)).rejects.toThrow('escenarios internos');
  });

  it('remove elimina un escenario sin información asociada', async () => {
    venues.findOneBy.mockResolvedValue(venue());

    const result = await service.remove(1);

    expect(result.message).toContain('eliminado');
    expect(venues.remove).toHaveBeenCalled();
  });
});
