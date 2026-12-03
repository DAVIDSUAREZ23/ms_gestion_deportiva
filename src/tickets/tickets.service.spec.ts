import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { buildMatch, buildPhase } from '../common/testing/competition.fixtures';
import { fanWith } from '../common/testing/person.fixtures';
import { asRepository, createRepositoryMock, RepositoryMock } from '../common/testing/repository.mock';
import { FansService } from '../fans/fans.service';
import { FanMapper } from '../fans/mappers/fan.mapper';
import { Match, MatchStatus } from '../matches/entities/match.entity';
import { MatchesService } from '../matches/matches.service';
import { PaymentGateway } from '../payments/entities/payment-gateway.entity';
import { PhaseType } from '../phases/entities/phase.entity';
import { TeamMapper } from '../teams/mappers/team.mapper';
import { VenueSection } from '../venue-sections/entities/venue-section.entity';
import { VenueSectionMapper } from '../venue-sections/mappers/venue-section.mapper';
import { VenueSectionsService } from '../venue-sections/venue-sections.service';
import { Venue } from '../venues/entities/venue.entity';
import { VenueMapper } from '../venues/mappers/venue.mapper';
import { Ticket, TicketStatus } from './entities/ticket.entity';
import { TicketMapper } from './mappers/ticket.mapper';
import { TicketsRepository } from './repositories/tickets.repository';
import { TicketsService } from './tickets.service';

const VENUE = Object.assign(new Venue(), { id: 1, name: 'Palogrande', city: 'Manizales', active: true });
const OTHER_VENUE = Object.assign(new Venue(), { id: 2, name: 'Otro', city: null, active: true });
const SECTION = Object.assign(new VenueSection(), { id: 3, name: 'Oriental', capacity: 2, price: 50000, active: true, venue: VENUE });
const FAN = fanWith({ id: 4, userId: 7, displayName: 'Ana', email: 'ana@correo.com', active: true });
const PHASE = buildPhase(PhaseType.KNOCKOUT);
const UPCOMING = buildMatch(PHASE, { venue: VENUE, scheduledAt: new Date('2999-02-10T15:00:00') });
const EPAYCO = Object.assign(new PaymentGateway(), { id: 9, code: 'EPAYCO', name: 'ePayco' });
const BUY = { matchId: UPCOMING.id, sectionId: SECTION.id };

describe('TicketsService (Boleto: reserva del cupo)', () => {
  let ticketsRepository: RepositoryMock<Ticket>;
  let matchesRepository: RepositoryMock<Match> & { update: jest.Mock };
  let matchesService: { findOrFail: jest.Mock };
  let sectionsService: { findOrFail: jest.Mock };
  let occupied: jest.Mock;
  let service: TicketsService;

  beforeEach(() => {
    ticketsRepository = createRepositoryMock<Ticket>();
    matchesRepository = Object.assign(createRepositoryMock<Match>(), { update: jest.fn().mockResolvedValue(undefined) });
    matchesService = { findOrFail: jest.fn().mockResolvedValue({ ...UPCOMING }) };
    sectionsService = { findOrFail: jest.fn().mockResolvedValue(SECTION) };
    occupied = jest.fn().mockResolvedValue(0);
    const manager = { query: jest.fn().mockResolvedValue([]), getRepository: () => ({ save: ticketsRepository.save }) };
    const dataSource = { transaction: (work: (m: typeof manager) => unknown) => work(manager) };
    const venueMapper = new VenueMapper();
    service = new TicketsService(
      asRepository(ticketsRepository),
      asRepository(matchesRepository),
      asRepository(createRepositoryMock<VenueSection>()),
      { findActiveByUserOrFail: jest.fn().mockResolvedValue(FAN) } as unknown as FansService,
      matchesService as unknown as MatchesService,
      sectionsService as unknown as VenueSectionsService,
      new VenueSectionMapper(venueMapper),
      new TicketMapper(new TeamMapper(), venueMapper, new VenueSectionMapper(venueMapper), new FanMapper(new TeamMapper())),
      { countActiveByMatchAndSection: jest.fn(), countOccupied: occupied } as unknown as TicketsRepository,
      dataSource as unknown as DataSource,
    );
  });

  it('reserve guarda el boleto pendiente de pago con el precio vigente y un cupo reservado por minutos', async () => {
    const ticket = await service.reserve(7, BUY, EPAYCO);

    expect(ticket.code).toMatch(/^TK-[0-9A-F]{8}$/);
    expect(ticket.price).toBe(50000);
    expect(ticket.status).toBe(TicketStatus.PENDING_PAYMENT);
    expect(ticket.paymentGateway).toBe(EPAYCO);
    expect(ticket.reservationExpiresAt!.getTime()).toBeGreaterThan(Date.now());
  });

  it('reserve con la localidad agotada responde conflicto y no guarda', async () => {
    occupied.mockResolvedValue(2);

    await expect(service.reserve(7, BUY, EPAYCO)).rejects.toThrow(ConflictException);
    expect(ticketsRepository.save).not.toHaveBeenCalled();
  });

  it('reserve de una localidad de otro escenario responde solicitud inválida', async () => {
    sectionsService.findOrFail.mockResolvedValue({ ...SECTION, venue: OTHER_VENUE });

    await expect(service.reserve(7, BUY, EPAYCO)).rejects.toThrow(BadRequestException);
  });

  it('reserve para un partido finalizado responde solicitud inválida', async () => {
    matchesService.findOrFail.mockResolvedValue(buildMatch(PHASE, { venue: VENUE, status: MatchStatus.FINISHED }));

    await expect(service.reserve(7, BUY, EPAYCO)).rejects.toThrow(BadRequestException);
  });

  it('reserve con la venta cerrada por el administrador responde solicitud inválida', async () => {
    matchesService.findOrFail.mockResolvedValue({ ...UPCOMING, ticketSalesEnabled: false });

    await expect(service.reserve(7, BUY, EPAYCO)).rejects.toThrow('no está habilitada');
  });

  it('setTicketSales cierra la venta de un partido programado', async () => {
    const closed = await service.setTicketSales(UPCOMING.id, { enabled: false });

    expect(closed.ticketSalesEnabled).toBe(false);
    expect(matchesRepository.update).toHaveBeenCalledWith(UPCOMING.id, { ticketSalesEnabled: false });
  });

  it('cancelMine marca el boleto como cancelado y lo conserva', async () => {
    const ticket = Object.assign(new Ticket(), { id: 9, code: 'TK-1', match: UPCOMING, section: SECTION, price: 50000, status: TicketStatus.ACTIVE, cancelledAt: null });
    ticketsRepository.findOne.mockResolvedValue(ticket);

    const result = await service.cancelMine(7, 9);

    expect(result.status).toBe(TicketStatus.CANCELLED);
    expect(ticketsRepository.remove).not.toHaveBeenCalled();
  });

  it('cancelMine de un boleto ajeno o inexistente responde no encontrado', async () => {
    ticketsRepository.findOne.mockResolvedValue(null);

    await expect(service.cancelMine(7, 99)).rejects.toThrow(NotFoundException);
  });
});
