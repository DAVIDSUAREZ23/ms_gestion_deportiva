import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { buildMatch, buildPhase } from '../common/testing/competition.fixtures';
import { asRepository, createRepositoryMock, RepositoryMock } from '../common/testing/repository.mock';
import { FansService } from '../fans/fans.service';
import { FanMapper } from '../fans/mappers/fan.mapper';
import { FanPaymentMethod } from '../fan-payment-methods/entities/fan-payment-method.entity';
import { FanPaymentMethodsService } from '../fan-payment-methods/fan-payment-methods.service';
import { FanPaymentMethodMapper } from '../fan-payment-methods/mappers/fan-payment-method.mapper';
import { Match, MatchStatus } from '../matches/entities/match.entity';
import { PaymentGateway } from '../payments/entities/payment-gateway.entity';
import { PaymentMethod } from '../payments/entities/payment-method.entity';
import { PaymentGatewayPort } from '../payments/gateways/payment-gateway.port';
import { PaymentGatewayMapper } from '../payments/mappers/payment-gateway.mapper';
import { PaymentMethodMapper } from '../payments/mappers/payment-method.mapper';
import { PaymentGatewaysService } from '../payments/services/payment-gateways.service';
import { PaymentMethodsService } from '../payments/services/payment-methods.service';
import { PhaseType } from '../phases/entities/phase.entity';
import { TeamMapper } from '../teams/mappers/team.mapper';
import { VenueMapper } from '../venues/mappers/venue.mapper';
import { BetNotificationsService } from '../notifications/bet-notifications.service';
import { WalletsService } from '../wallets/services/wallets.service';
import { Bet, BetStatus } from './entities/bet.entity';
import { BetSelection, MatchOdd } from './entities/match-odd.entity';
import { BetMapper } from './mappers/bet.mapper';
import { OddMapper } from './mappers/odd.mapper';
import { BetsService } from './services/bets.service';
import { OddsService } from './services/odds.service';
import { fanWith } from '../common/testing/person.fixtures';

const PHASE = buildPhase(PhaseType.GROUP_STAGE);
const MATCH = buildMatch(PHASE, { scheduledAt: new Date('2999-02-10T15:00:00') });
const FAN = fanWith({ id: 4, userId: 7, displayName: 'Ana', email: 'ana@correo.com', active: true });
const ODD = Object.assign(new MatchOdd(), { id: 1, match: MATCH, selection: BetSelection.HOME, odds: 2.5, active: true });
const WALLET_METHOD = Object.assign(new PaymentMethod(), { id: 1, code: 'WALLET', name: 'Monedero', active: true });
const CARD_METHOD = Object.assign(new PaymentMethod(), { id: 2, code: 'CARD', name: 'Tarjeta', active: true });
const NO_GATEWAY = Object.assign(new PaymentGateway(), { id: 2, code: 'NONE', name: 'Sin pasarela', active: true, sandbox: false });
const WOMPI = Object.assign(new PaymentGateway(), { id: 1, code: 'WOMPI', name: 'Wompi', active: true, sandbox: true });
const CARD = Object.assign(new FanPaymentMethod(), {
  id: 3,
  fan: FAN,
  paymentMethod: CARD_METHOD,
  alias: 'Visa principal',
  holderName: 'Ana Perez',
  last4: '4242',
  maskedNumber: '**** **** **** 4242',
  brand: 'VISA',
  active: true,
  deletedAt: null,
});

function buildBet(overrides: Partial<Bet> = {}): Bet {
  return Object.assign(new Bet(), {
    id: 1,
    code: 'AP-1',
    fan: FAN,
    match: MATCH,
    selection: BetSelection.HOME,
    amount: 10000,
    odds: 2.5,
    potentialPayout: 25000,
    status: BetStatus.ACTIVE,
    paymentMethod: WALLET_METHOD,
    fanPaymentMethod: null,
    paymentMethodLabel: 'Monedero',
    paymentMethodMasked: null,
    paymentGateway: NO_GATEWAY,
    paymentReference: null,
    placedAt: new Date('2999-02-01T15:00:00'),
    paidAt: new Date('2999-02-01T15:00:00'),
    settledAt: null,
    settledAmount: null,
    ...overrides,
  });
}

describe('BetsService (Apuestas)', () => {
  let betsRepository: RepositoryMock<Bet>;
  let matchesRepository: RepositoryMock<Match>;
  let fansService: { findActiveByUserOrFail: jest.Mock };
  let oddsService: { findActiveOrFail: jest.Mock };
  let walletsService: {
    debitForBet: jest.Mock;
    creditBetWin: jest.Mock;
    reverseBetWin: jest.Mock;
    refundBet: jest.Mock;
  };
  let paymentMethodsService: { findActiveByCodeOrFail: jest.Mock };
  let paymentGatewaysService: { findActiveByCodeOrFail: jest.Mock; findDefaultOrFail: jest.Mock };
  let fanPaymentMethodsService: { findActiveOwnedOrFail: jest.Mock };
  let gatewayPort: { charge: jest.Mock };
  let betNotifications: { notifyPlaced: jest.Mock; notifySettled: jest.Mock };
  let service: BetsService;

  beforeEach(() => {
    betsRepository = createRepositoryMock<Bet>();
    matchesRepository = createRepositoryMock<Match>();
    matchesRepository.findOne.mockResolvedValue(MATCH);

    fansService = { findActiveByUserOrFail: jest.fn().mockResolvedValue(FAN) };
    oddsService = { findActiveOrFail: jest.fn().mockResolvedValue(ODD) };
    walletsService = {
      debitForBet: jest.fn().mockResolvedValue(undefined),
      creditBetWin: jest.fn().mockResolvedValue(undefined),
      reverseBetWin: jest.fn().mockResolvedValue(undefined),
      refundBet: jest.fn().mockResolvedValue(undefined),
    };
    paymentMethodsService = { findActiveByCodeOrFail: jest.fn().mockResolvedValue(WALLET_METHOD) };
    paymentGatewaysService = {
      findActiveByCodeOrFail: jest.fn().mockResolvedValue(NO_GATEWAY),
      findDefaultOrFail: jest.fn().mockResolvedValue(WOMPI),
    };
    fanPaymentMethodsService = {
      findActiveOwnedOrFail: jest.fn().mockResolvedValue(CARD),
    };
    gatewayPort = {
      charge: jest.fn().mockResolvedValue({ approved: true, reference: 'SIM-AP-1' }),
    };

    betNotifications = { notifyPlaced: jest.fn(), notifySettled: jest.fn() };

    const manager = {
      query: jest.fn().mockResolvedValue([]),
      getRepository: jest.fn(() => betsRepository),
    };
    const dataSource = { transaction: jest.fn((callback) => callback(manager)) } as unknown as DataSource;

    const teamMapper = new TeamMapper();
    service = new BetsService(
      asRepository(betsRepository),
      asRepository(matchesRepository),
      dataSource,
      fansService as unknown as FansService,
      oddsService as unknown as OddsService,
      walletsService as unknown as WalletsService,
      paymentMethodsService as unknown as PaymentMethodsService,
      paymentGatewaysService as unknown as PaymentGatewaysService,
      fanPaymentMethodsService as unknown as FanPaymentMethodsService,
      new FanPaymentMethodMapper(),
      gatewayPort as unknown as PaymentGatewayPort,
      new BetMapper(
        teamMapper,
        new VenueMapper(),
        new PaymentMethodMapper(),
        new PaymentGatewayMapper(),
        new FanPaymentMethodMapper(),
        new FanMapper(teamMapper),
        new OddMapper(),
      ),
      betNotifications as unknown as BetNotificationsService,
    );
  });

  const createDto = {
    matchId: MATCH.id,
    selection: BetSelection.HOME,
    amount: 10000,
  };

  it('create debita el monedero y deja la apuesta activa con la cuota congelada', async () => {
    const bet = await service.create(7, createDto);

    expect(bet.code).toMatch(/^AP-[0-9A-F]{8}$/);
    expect(bet.odds).toBe(2.5);
    expect(bet.potentialPayout).toBe(25000);
    expect(bet.status).toBe(BetStatus.ACTIVE);
    expect(bet.paymentMethod.code).toBe('WALLET');
    expect(walletsService.debitForBet).toHaveBeenCalledWith(
      expect.anything(),
      FAN.id,
      10000,
      expect.objectContaining({ amount: 10000 }),
    );
  });

  it('create con método guardado cobra la pasarela y no debita el monedero', async () => {
    const bet = await service.create(7, { ...createDto, fanPaymentMethodId: CARD.id });

    expect(fanPaymentMethodsService.findActiveOwnedOrFail).toHaveBeenCalledWith(FAN.id, CARD.id);
    expect(gatewayPort.charge).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 10000, paymentMethodCode: 'CARD', gatewayCode: 'WOMPI' }),
    );
    expect(walletsService.debitForBet).not.toHaveBeenCalled();
    expect(bet.status).toBe(BetStatus.ACTIVE);
    expect(bet.fanPaymentMethod?.id).toBe(CARD.id);
    expect(bet.paymentMethodLabel).toBe('VISA **** 4242');
    expect(bet.paymentMethodMasked).toBe('**** **** **** 4242');
  });

  it('create con método guardado y pago rechazado deja la apuesta rechazada', async () => {
    gatewayPort.charge.mockResolvedValue({ approved: false, reference: 'SIM-AP-1' });

    await expect(service.create(7, { ...createDto, fanPaymentMethodId: CARD.id })).rejects.toThrow(
      BadRequestException,
    );

    expect(walletsService.debitForBet).not.toHaveBeenCalled();
    expect(betsRepository.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: BetStatus.PAYMENT_FAILED }),
    );
  });

  it('create con un método de otro aficionado o inactivo responde error', async () => {
    fanPaymentMethodsService.findActiveOwnedOrFail.mockRejectedValue(new BadRequestException('inactivo'));

    await expect(service.create(7, { ...createDto, fanPaymentMethodId: 99 })).rejects.toThrow(
      BadRequestException,
    );
    expect(gatewayPort.charge).not.toHaveBeenCalled();
  });

  it('create con una apuesta pendiente o activa en el partido responde conflicto', async () => {
    betsRepository.existsBy.mockResolvedValue(true);

    await expect(service.create(7, createDto)).rejects.toThrow(ConflictException);
    expect(walletsService.debitForBet).not.toHaveBeenCalled();
  });

  it('create sin saldo suficiente responde solicitud inválida y no activa la apuesta', async () => {
    walletsService.debitForBet.mockRejectedValue(new BadRequestException('Saldo insuficiente'));

    await expect(service.create(7, createDto)).rejects.toThrow(BadRequestException);
  });

  it('create sin cuota activa para la selección responde solicitud inválida', async () => {
    oddsService.findActiveOrFail.mockRejectedValue(new BadRequestException('sin cuota'));

    await expect(service.create(7, createDto)).rejects.toThrow(BadRequestException);
  });

  it('create con el partido finalizado responde solicitud inválida', async () => {
    matchesRepository.findOne.mockResolvedValue(buildMatch(PHASE, { status: MatchStatus.FINISHED }));

    await expect(service.create(7, createDto)).rejects.toThrow(BadRequestException);
  });

  it('create con un monto fuera de los topes responde solicitud inválida', async () => {
    await expect(service.create(7, { ...createDto, amount: 500 })).rejects.toThrow(BadRequestException);
  });

  it('findUpcomingMatches devuelve solo las cuotas activas del partido', async () => {
    const active = Object.assign(new MatchOdd(), {
      id: 1,
      selection: BetSelection.HOME,
      odds: 2.5,
      active: true,
    });
    const inactive = Object.assign(new MatchOdd(), {
      id: 2,
      selection: BetSelection.DRAW,
      odds: 3,
      active: false,
    });
    matchesRepository.find.mockResolvedValue([buildMatch(PHASE, { odds: [active, inactive] })]);

    const result = await service.findUpcomingMatches();

    expect(result).toHaveLength(1);
    expect(result[0].odds).toHaveLength(1);
    expect(result[0].odds[0].matchId).toBe(50);
  });

  it('settleMatch marca WON al acertar, LOST al fallar, guarda el valor pagado y avisa al aficionado', async () => {
    const winner = buildBet({ id: 1, selection: BetSelection.HOME });
    const loser = buildBet({ id: 2, selection: BetSelection.AWAY });
    betsRepository.find.mockResolvedValue([winner, loser]);

    await service.settleMatch(MATCH.id, 2, 1);

    expect(winner.status).toBe(BetStatus.WON);
    expect(winner.settledAmount).toBe(25000);
    expect(loser.status).toBe(BetStatus.LOST);
    expect(loser.settledAmount).toBe(0);
    expect(winner.settledAt).not.toBeNull();
    expect(walletsService.creditBetWin).toHaveBeenCalledWith(expect.anything(), FAN.id, 25000, winner);
    expect(betsRepository.save).toHaveBeenCalledWith([winner, loser]);
    expect(betNotifications.notifySettled).toHaveBeenCalledTimes(2);
  });

  it('settleMatch solo liquida apuestas activas: una ya liquidada no se vuelve a liquidar', async () => {
    betsRepository.find.mockResolvedValue([]);

    await service.settleMatch(MATCH.id, 0, 3);

    expect(betsRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { match: { id: MATCH.id }, status: BetStatus.ACTIVE } }),
    );
    expect(walletsService.creditBetWin).not.toHaveBeenCalled();
    expect(walletsService.reverseBetWin).not.toHaveBeenCalled();
  });

  it('settleMatch rechaza liquidar dos veces la misma apuesta', async () => {
    betsRepository.find.mockResolvedValue([buildBet({ status: BetStatus.WON })]);

    await expect(service.settleMatch(MATCH.id, 2, 1)).rejects.toThrow(ConflictException);
  });

  it('settleMatch acredita las ganancias al monedero aunque se haya pagado con pasarela', async () => {
    const bet = buildBet({
      selection: BetSelection.HOME,
      paymentMethod: CARD_METHOD,
      fanPaymentMethod: CARD,
      paymentMethodLabel: 'VISA **** 4242',
    });
    betsRepository.find.mockResolvedValue([bet]);

    await service.settleMatch(MATCH.id, 2, 1);

    expect(bet.status).toBe(BetStatus.WON);
    expect(walletsService.creditBetWin).toHaveBeenCalledWith(expect.anything(), FAN.id, 25000, bet);
  });

  it('voidMatch anula las apuestas vivas y devuelve al monedero lo apostado', async () => {
    const active = buildBet({ id: 1, status: BetStatus.ACTIVE });
    betsRepository.find.mockResolvedValue([active]);

    await service.voidMatch(MATCH.id);

    expect(active.status).toBe(BetStatus.VOID);
    expect(active.settledAmount).toBe(10000);
    expect(active.settledAt).not.toBeNull();
    expect(walletsService.refundBet).toHaveBeenCalledWith(expect.anything(), FAN.id, 10000, active);
  });

  it('voidMatch no devuelve una apuesta pendiente que nunca se cobró', async () => {
    const pending = buildBet({ id: 1, status: BetStatus.PENDING_PAYMENT });
    betsRepository.find.mockResolvedValue([pending]);

    await service.voidMatch(MATCH.id);

    expect(pending.status).toBe(BetStatus.VOID);
    expect(pending.settledAmount).toBe(0);
    expect(walletsService.refundBet).not.toHaveBeenCalled();
  });

  it('create avisa al aficionado que la apuesta quedó registrada', async () => {
    await service.create(FAN.person.userId!, createDto);

    expect(betNotifications.notifyPlaced).toHaveBeenCalledTimes(1);
  });

  it('cancelMine antes del partido cancela la apuesta y devuelve lo apostado al monedero', async () => {
    const bet = buildBet({ status: BetStatus.ACTIVE });
    betsRepository.findOne.mockResolvedValue(bet);

    const result = await service.cancelMine(FAN.person.userId!, bet.id);

    expect(result.status).toBe(BetStatus.CANCELLED);
    expect(result.settledAmount).toBe(10000);
    expect(walletsService.refundBet).toHaveBeenCalledWith(expect.anything(), FAN.id, 10000, bet);
    expect(betNotifications.notifySettled).toHaveBeenCalledWith(bet);
  });

  it('cancelMine con el partido iniciado responde solicitud inválida', async () => {
    betsRepository.findOne.mockResolvedValue(
      buildBet({ match: buildMatch(PHASE, { scheduledAt: new Date('2000-01-01T15:00:00') }) }),
    );

    await expect(service.cancelMine(FAN.person.userId!, 1)).rejects.toThrow(BadRequestException);
    expect(walletsService.refundBet).not.toHaveBeenCalled();
  });

  it('cancelMine de una apuesta ya liquidada responde solicitud inválida', async () => {
    betsRepository.findOne.mockResolvedValue(buildBet({ status: BetStatus.WON }));

    await expect(service.cancelMine(FAN.person.userId!, 1)).rejects.toThrow(BadRequestException);
  });

  it('cancelMine de una apuesta ajena responde no encontrado', async () => {
    betsRepository.findOne.mockResolvedValue(null);

    await expect(service.cancelMine(FAN.person.userId!, 1)).rejects.toThrow(NotFoundException);
  });

  it('retryPayment solo se permite sobre una apuesta rechazada', async () => {
    betsRepository.findOne.mockResolvedValue(buildBet({ status: BetStatus.ACTIVE }));

    await expect(service.retryPayment(7, 1)).rejects.toThrow(BadRequestException);
  });

  it('retryPayment cobra del monedero una apuesta rechazada', async () => {
    betsRepository.findOne.mockResolvedValue(buildBet({ status: BetStatus.PAYMENT_FAILED }));

    const bet = await service.retryPayment(7, 1);

    expect(walletsService.debitForBet).toHaveBeenCalledWith(expect.anything(), FAN.id, 10000, expect.anything());
    expect(bet.status).toBe(BetStatus.ACTIVE);
    expect(bet.paymentMethod.code).toBe('WALLET');
  });

  it('retryPayment con otra apuesta viva en el partido responde conflicto', async () => {
    betsRepository.findOne.mockResolvedValue(buildBet({ status: BetStatus.PAYMENT_FAILED }));
    betsRepository.existsBy.mockResolvedValue(true);

    await expect(service.retryPayment(7, 1)).rejects.toThrow(ConflictException);
    expect(walletsService.debitForBet).not.toHaveBeenCalled();
  });

  it('retryPayment con método guardado vuelve a cobrar la pasarela', async () => {
    betsRepository.findOne.mockResolvedValue(
      buildBet({
        status: BetStatus.PAYMENT_FAILED,
        paymentMethod: CARD_METHOD,
        fanPaymentMethod: CARD,
        paymentMethodLabel: 'VISA **** 4242',
      }),
    );

    const bet = await service.retryPayment(7, 1);

    expect(gatewayPort.charge).toHaveBeenCalledWith(
      expect.objectContaining({ paymentMethodCode: 'CARD', gatewayCode: 'WOMPI' }),
    );
    expect(walletsService.debitForBet).not.toHaveBeenCalled();
    expect(bet.status).toBe(BetStatus.ACTIVE);
    expect(bet.paymentReference).toBe('SIM-AP-1');
  });

  it('voidMatch devuelve al monedero también las apuestas pagadas con pasarela', async () => {
    const active = buildBet({
      status: BetStatus.ACTIVE,
      paymentMethod: CARD_METHOD,
      fanPaymentMethod: CARD,
    });
    betsRepository.find.mockResolvedValue([active]);

    await service.voidMatch(MATCH.id);

    expect(active.status).toBe(BetStatus.VOID);
    expect(walletsService.refundBet).toHaveBeenCalledWith(expect.anything(), FAN.id, 10000, active);
  });
});
