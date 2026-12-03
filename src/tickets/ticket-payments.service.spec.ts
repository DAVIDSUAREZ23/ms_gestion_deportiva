import { createHash } from 'node:crypto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildMatch, buildPhase } from '../common/testing/competition.fixtures';
import { fanWith } from '../common/testing/person.fixtures';
import { asRepository, createRepositoryMock, RepositoryMock } from '../common/testing/repository.mock';
import { FanMapper } from '../fans/mappers/fan.mapper';
import { EpaycoClient, EpaycoTransactionData } from '../payments/epayco/epayco.client';
import { PaymentGateway } from '../payments/entities/payment-gateway.entity';
import { PaymentGatewaysService } from '../payments/services/payment-gateways.service';
import { PhaseType } from '../phases/entities/phase.entity';
import { TeamMapper } from '../teams/mappers/team.mapper';
import { VenueSection } from '../venue-sections/entities/venue-section.entity';
import { VenueSectionMapper } from '../venue-sections/mappers/venue-section.mapper';
import { Venue } from '../venues/entities/venue.entity';
import { VenueMapper } from '../venues/mappers/venue.mapper';
import { EpaycoConfirmationSource, EpaycoTransaction } from './entities/epayco-transaction.entity';
import { Ticket, TicketStatus } from './entities/ticket.entity';
import { TicketMapper } from './mappers/ticket.mapper';
import { TicketPaymentsService } from './ticket-payments.service';
import { TicketsService } from './tickets.service';

const ENV: Record<string, string> = {
  EPAYCO_PUBLIC_KEY: 'pub_test',
  EPAYCO_P_CUST_ID_CLIENTE: '12345',
  EPAYCO_P_KEY: 'llave_p',
  EPAYCO_TEST: 'true',
  EPAYCO_RESPONSE_URL: 'http://localhost:3000/dashboard/boleteria/respuesta',
};
const VENUE = Object.assign(new Venue(), { id: 1, name: 'Palogrande', city: 'Manizales', active: true });
const SECTION = Object.assign(new VenueSection(), { id: 3, name: 'Oriental', capacity: 10, price: 50000, active: true, venue: VENUE });
const FAN = fanWith({ id: 4, userId: 7, firstName: 'Ana', lastName: 'Ríos', displayName: 'Ana', email: 'ana@correo.com', active: true });
const MATCH = buildMatch(buildPhase(PhaseType.KNOCKOUT), { venue: VENUE });

function pendingTicket(): Ticket {
  return Object.assign(new Ticket(), {
    id: 11, code: 'TK-ABCD1234', match: MATCH, fan: FAN, section: SECTION, price: 50000,
    status: TicketStatus.PENDING_PAYMENT, paymentReference: null, paidAt: null, reservationExpiresAt: new Date(Date.now() + 60_000), cancelledAt: null,
  });
}

// Transacción como la firma ePayco: sha256(p_cust_id_cliente^p_key^ref^transaction^amount^currency)
function signed(overrides: Partial<EpaycoTransactionData> = {}): EpaycoTransactionData {
  const data = { x_ref_payco: '987654', x_transaction_id: '555', x_id_invoice: 'TK-ABCD1234', x_amount: '50000.00', x_currency_code: 'COP', x_cod_response: '1', x_response: 'Aceptada', x_franchise: 'VS', x_signature: '', ...overrides };
  data.x_signature = createHash('sha256').update(['12345', 'llave_p', data.x_ref_payco, data.x_transaction_id, data.x_amount, data.x_currency_code].join('^')).digest('hex');
  return { ...data, ...(overrides.x_signature !== undefined && { x_signature: overrides.x_signature }) };
}

describe('TicketPaymentsService (venta de entradas con ePayco)', () => {
  let tickets: RepositoryMock<Ticket>;
  let transactions: RepositoryMock<EpaycoTransaction>;
  let ticketsService: { reserve: jest.Mock };
  let epayco: EpaycoClient;
  let service: TicketPaymentsService;

  beforeEach(() => {
    tickets = createRepositoryMock<Ticket>();
    tickets.findOne.mockResolvedValue(pendingTicket());
    transactions = createRepositoryMock<EpaycoTransaction>();
    ticketsService = { reserve: jest.fn().mockResolvedValue(pendingTicket()) };
    epayco = new EpaycoClient({ get: (key: string, fallback?: string) => ENV[key] ?? fallback } as unknown as ConfigService);
    const venueMapper = new VenueMapper();
    service = new TicketPaymentsService(
      asRepository(tickets),
      asRepository(transactions),
      ticketsService as unknown as TicketsService,
      { findActiveByCodeOrFail: jest.fn().mockResolvedValue(Object.assign(new PaymentGateway(), { code: 'EPAYCO' })) } as unknown as PaymentGatewaysService,
      epayco,
      new TicketMapper(new TeamMapper(), venueMapper, new VenueSectionMapper(venueMapper), new FanMapper(new TeamMapper())),
    );
  });

  it('checkout manda a ePayco el valor exacto del boleto, su factura y el correo del aficionado', async () => {
    const { ticket, checkout } = await service.checkout(7, { matchId: MATCH.id, sectionId: SECTION.id });

    expect(ticket.status).toBe(TicketStatus.PENDING_PAYMENT);
    expect(checkout).toEqual(expect.objectContaining({ key: 'pub_test', test: true, amount: '50000.00', currency: 'cop', invoice: 'TK-ABCD1234', email_billing: 'ana@correo.com', name_billing: 'Ana Ríos' }));
  });

  it('checkout sin las llaves de ePayco no reserva el cupo', async () => {
    epayco = new EpaycoClient({ get: () => undefined } as unknown as ConfigService);
    const unconfigured = new TicketPaymentsService(
      asRepository(tickets), asRepository(transactions), ticketsService as unknown as TicketsService,
      {} as PaymentGatewaysService, epayco, {} as TicketMapper,
    );

    await expect(unconfigured.checkout(7, { matchId: MATCH.id, sectionId: SECTION.id })).rejects.toThrow('ePayco no está configurado');
    expect(ticketsService.reserve).not.toHaveBeenCalled();
  });

  it('una confirmación aceptada deja el boleto pagado y registra que ePayco lo confirmó', async () => {
    const result = await service.confirm(signed());

    const saved = transactions.save.mock.calls[0][0] as EpaycoTransaction;
    expect(saved.refPayco).toBe('987654');
    expect(saved.responseCode).toBe(1);
    expect(saved.source).toBe(EpaycoConfirmationSource.CONFIRMATION);
    const ticket = tickets.save.mock.calls[0][0] as Ticket;
    expect(ticket.status).toBe(TicketStatus.ACTIVE);
    expect(ticket.paymentReference).toBe('987654');
    expect(ticket.paidAt).not.toBeNull();
    expect(result.message).toContain('ACTIVE');
  });

  it('una confirmación rechazada deja el boleto rechazado y libera el cupo', async () => {
    await service.confirm(signed({ x_cod_response: '2', x_response: 'Rechazada' }));

    const ticket = tickets.save.mock.calls[0][0] as Ticket;
    expect(ticket.status).toBe(TicketStatus.PAYMENT_FAILED);
    expect(ticket.reservationExpiresAt).toBeNull();
  });

  it('una firma alterada se rechaza y no cambia nada', async () => {
    await expect(service.confirm(signed({ x_signature: 'firma-falsa' }))).rejects.toThrow('firma');
    expect(transactions.save).not.toHaveBeenCalled();
  });

  it('un valor distinto al precio del boleto se rechaza', async () => {
    await expect(service.confirm(signed({ x_amount: '1000.00' }))).rejects.toThrow(BadRequestException);
  });

  it('la misma confirmación dos veces no se registra de nuevo', async () => {
    transactions.existsBy.mockResolvedValue(true);

    await service.confirm(signed());

    expect(transactions.save).not.toHaveBeenCalled();
  });

  it('verifyFromResponse consulta la transacción en ePayco y la registra como respuesta', async () => {
    jest.spyOn(epayco, 'findByReference').mockResolvedValue(signed());

    const ticket = await service.verifyFromResponse(7, '987654');

    expect(ticket.status).toBe(TicketStatus.ACTIVE);
    expect((transactions.save.mock.calls[0][0] as EpaycoTransaction).source).toBe(EpaycoConfirmationSource.RESPONSE);
  });

  it('verifyFromResponse de un boleto de otro aficionado responde no encontrado', async () => {
    jest.spyOn(epayco, 'findByReference').mockResolvedValue(signed());

    await expect(service.verifyFromResponse(99, '987654')).rejects.toThrow(NotFoundException);
  });
});
