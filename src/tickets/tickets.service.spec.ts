import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { buildMatch, buildPhase } from '../common/testing/competition.fixtures';
import { asRepository, createRepositoryMock, RepositoryMock } from '../common/testing/repository.mock';
import { FanPaymentMethodsService } from '../fan-payment-methods/fan-payment-methods.service';
import { FanPaymentMethod } from '../fan-payment-methods/entities/fan-payment-method.entity';
import { FanPaymentMethodMapper } from '../fan-payment-methods/mappers/fan-payment-method.mapper';
import { Fan } from '../fans/entities/fan.entity';
import { FansService } from '../fans/fans.service';
import { FanMapper } from '../fans/mappers/fan.mapper';
import { Match, MatchStatus } from '../matches/entities/match.entity';
import { MatchesService } from '../matches/matches.service';
import { PaymentGateway } from '../payments/entities/payment-gateway.entity';
import { PaymentMethod } from '../payments/entities/payment-method.entity';
import { PaymentGatewayPort } from '../payments/gateways/payment-gateway.port';
import { PaymentGatewaysService } from '../payments/services/payment-gateways.service';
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
const FAN = Object.assign(new Fan(), { id: 4, userId: 7, displayName: 'Ana', email: 'ana@correo.com', active: true });
const PHASE = buildPhase(PhaseType.KNOCKOUT);
const UPCOMING = buildMatch(PHASE, { venue: VENUE, scheduledAt: new Date('2999-02-10T15:00:00') });
const CARD = Object.assign(new PaymentMethod(), { id: 1, code: 'CARD', name: 'Tarjeta' });
const SAVED_CARD = Object.assign(new FanPaymentMethod(), { id: 5, paymentMethod: CARD, brand: 'VISA', last4: '4242' });
const GATEWAY = Object.assign(new PaymentGateway(), { id: 1, code: 'WOMPI', name: 'Wompi' });
const BUY = { matchId: UPCOMING.id, sectionId: SECTION.id, fanPaymentMethodId: SAVED_CARD.id };

describe('TicketsService (Boleto)', () => {
  let ticketsRepository: RepositoryMock<Ticket>;
  let matchesRepository: RepositoryMock<Match> & { update: jest.Mock };
  let matchesService: { findOrFail: jest.Mock };
  let sectionsService: { findOrFail: jest.Mock };
  let fanPaymentMethodsService: { findActiveOwnedOrFail: jest.Mock };
  let gateway: { charge: jest.Mock };
  let seatsTaken: jest.Mock;
  let service: TicketsService;

  beforeEach(() => {
    ticketsRepository = createRepositoryMock<Ticket>();
    matchesRepository = Object.assign(createRepositoryMock<Match>(), { update: jest.fn().mockResolvedValue(undefined) });
    matchesService = { findOrFail: jest.fn().mockResolvedValue({ ...UPCOMING }) };
    sectionsService = { findOrFail: jest.fn().mockResolvedValue(SECTION) };
    fanPaymentMethodsService = { findActiveOwnedOrFail: jest.fn().mockResolvedValue(SAVED_CARD) };
    gateway = { charge: jest.fn().mockResolvedValue({ approved: true, reference: 'SIM-ABC-TK' }) };
    seatsTaken = jest.fn().mockResolvedValue(0);
    // La transacción usa el mismo repositorio simulado; countBy dice cuántos cupos hay ocupados
    const manager = {
      query: jest.fn().mockResolvedValue([]),
      getRepository: () => ({ countBy: seatsTaken, save: ticketsRepository.save }),
    };
    const dataSource = { transaction: (work: (m: typeof manager) => unknown) => work(manager) };
    const fansService = { findActiveByUserOrFail: jest.fn().mockResolvedValue(FAN) };
    const venueMapper = new VenueMapper();
    service = new TicketsService(
      asRepository(ticketsRepository),
      asRepository(matchesRepository),
      asRepository(createRepositoryMock<VenueSection>()),
      fansService as unknown as FansService,
      matchesService as unknown as MatchesService,
      sectionsService as unknown as VenueSectionsService,
      new VenueSectionMapper(venueMapper),
      new TicketMapper(new TeamMapper(), venueMapper, new VenueSectionMapper(venueMapper), new FanMapper(new TeamMapper())),
      { countActiveByMatchAndSection: jest.fn().mockResolvedValue(new Map()) } as unknown as TicketsRepository,
      fanPaymentMethodsService as unknown as FanPaymentMethodsService,
      new FanPaymentMethodMapper(),
      { findDefaultOrFail: jest.fn().mockResolvedValue(GATEWAY) } as unknown as PaymentGatewaysService,
      gateway as unknown as PaymentGatewayPort,
      dataSource as unknown as DataSource,
    );
  });

  it('buy cobra con el método del aficionado y emite el boleto activo con la referencia de pago', async () => {
    const ticket = await service.buy(7, BUY);

    expect(fanPaymentMethodsService.findActiveOwnedOrFail).toHaveBeenCalledWith(FAN.id, SAVED_CARD.id);
    expect(gateway.charge).toHaveBeenCalledWith(expect.objectContaining({ amount: 50000, paymentMethodCode: 'CARD' }));
    expect(ticket.code).toMatch(/^TK-[0-9A-F]{8}$/);
    expect(ticket.price).toBe(50000);
    expect(ticket.status).toBe(TicketStatus.ACTIVE);
    expect(ticket.paymentReference).toBe('SIM-ABC-TK');
    expect(ticket.paidAt).not.toBeNull();
  });

  it('buy con el pago rechazado deja el boleto rechazado e informa el motivo', async () => {
    gateway.charge.mockResolvedValue({ approved: false, reference: 'X' });

    await expect(service.buy(7, BUY)).rejects.toThrow('La pasarela rechazó el pago');
    const lastSaved = ticketsRepository.save.mock.calls.at(-1)?.[0] as Ticket;
    expect(lastSaved.status).toBe(TicketStatus.PAYMENT_FAILED);
  });

  it('buy con un método de pago ajeno no cobra nada', async () => {
    fanPaymentMethodsService.findActiveOwnedOrFail.mockRejectedValue(new NotFoundException('No tienes un método de pago con ese id'));

    await expect(service.buy(7, BUY)).rejects.toThrow(NotFoundException);
    expect(gateway.charge).not.toHaveBeenCalled();
  });

  it('buy con la localidad agotada responde conflicto y no cobra', async () => {
    seatsTaken.mockResolvedValue(2);

    await expect(service.buy(7, BUY)).rejects.toThrow(ConflictException);
    expect(ticketsRepository.save).not.toHaveBeenCalled();
    expect(gateway.charge).not.toHaveBeenCalled();
  });

  it('buy de una localidad de otro escenario responde solicitud inválida', async () => {
    sectionsService.findOrFail.mockResolvedValue({ ...SECTION, venue: OTHER_VENUE });

    await expect(service.buy(7, BUY)).rejects.toThrow(BadRequestException);
  });

  it('buy para un partido finalizado responde solicitud inválida', async () => {
    matchesService.findOrFail.mockResolvedValue(buildMatch(PHASE, { venue: VENUE, status: MatchStatus.FINISHED }));

    await expect(service.buy(7, BUY)).rejects.toThrow(BadRequestException);
  });

  it('buy con la venta cerrada por el administrador responde solicitud inválida', async () => {
    matchesService.findOrFail.mockResolvedValue({ ...UPCOMING, ticketSalesEnabled: false });

    await expect(service.buy(7, BUY)).rejects.toThrow('no está habilitada');
  });

  it('setTicketSales cierra y abre la venta de un partido programado', async () => {
    const closed = await service.setTicketSales(UPCOMING.id, { enabled: false });

    expect(closed.ticketSalesEnabled).toBe(false);
    expect(matchesRepository.update).toHaveBeenCalledWith(UPCOMING.id, { ticketSalesEnabled: false });
  });

  it('setTicketSales no abre la venta de un partido finalizado', async () => {
    matchesService.findOrFail.mockResolvedValue(buildMatch(PHASE, { venue: VENUE, status: MatchStatus.FINISHED }));

    await expect(service.setTicketSales(UPCOMING.id, { enabled: true })).rejects.toThrow(BadRequestException);
  });

  it('cancelMine marca el boleto como cancelado y lo conserva', async () => {
    const ticket = Object.assign(new Ticket(), { id: 9, code: 'TK-1', match: UPCOMING, section: SECTION, price: 50000, status: TicketStatus.ACTIVE, cancelledAt: null });
    ticketsRepository.findOne.mockResolvedValue(ticket);

    const result = await service.cancelMine(7, 9);

    expect(result.status).toBe(TicketStatus.CANCELLED);
    expect(result.cancelledAt).not.toBeNull();
    expect(ticketsRepository.remove).not.toHaveBeenCalled();
  });

  it('cancelMine de un boleto ajeno o inexistente responde no encontrado', async () => {
    ticketsRepository.findOne.mockResolvedValue(null);

    await expect(service.cancelMine(7, 99)).rejects.toThrow(NotFoundException);
  });
});
