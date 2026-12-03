import { BadRequestException, ConflictException } from '@nestjs/common';
import { BallsService } from '../balls/balls.service';
import { Ball } from '../balls/entities/ball.entity';
import { BallMapper } from '../balls/mappers/ball.mapper';
import { AWAY, buildMatch, buildPhase, buildTournament, HOME, SPORT } from '../common/testing/competition.fixtures';
import { asRepository, createRepositoryMock, RepositoryMock } from '../common/testing/repository.mock';
import { LiveEventsGateway } from '../gateways/live-events/live-events.gateway';
import { Match, MatchStatus } from '../matches/entities/match.entity';
import { PhaseType } from '../phases/entities/phase.entity';
import { PlayerContract } from '../player-contracts/entities/player-contract.entity';
import { Player } from '../players/entities/player.entity';
import { Sport } from '../sports/entities/sport.entity';
import { SportMapper } from '../sports/mappers/sport.mapper';
import { TeamMapper } from '../teams/mappers/team.mapper';
import { TrackingStatus } from './dto/tracking-response.dto';
import { MatchTracking } from './entities/match-tracking.entity';
import { TrackedPosition, TrackingTarget } from './entities/tracked-position.entity';
import { TrackingMapper } from './mappers/tracking.mapper';
import { MatchTrackingService } from './match-tracking.service';
import { TrackedPositionsRepository } from './repositories/tracked-positions.repository';

const PHASE = buildPhase(PhaseType.GROUP_STAGE, { tournament: buildTournament({ sport: SPORT }) });
const MATCH = buildMatch(PHASE);
const BALL = Object.assign(new Ball(), { id: 1, code: 'BAL-001', brand: 'Golty', model: null, sport: SPORT, active: true });
const STRIKER = Object.assign(new Player(), { id: 30, firstName: 'Dayro', lastName: 'Moreno', position: 'Delantero', active: true });
const KEEPER = Object.assign(new Player(), { id: 31, firstName: 'Álvaro', lastName: 'Montero', position: 'Portero', active: true });
const CONTRACTS = [
  Object.assign(new PlayerContract(), { id: 1, player: STRIKER, team: HOME }),
  Object.assign(new PlayerContract(), { id: 2, player: KEEPER, team: AWAY }),
];

function tracking(overrides: Partial<MatchTracking> = {}): MatchTracking {
  return Object.assign(new MatchTracking(), { id: 1, match: MATCH, ball: BALL, startedAt: new Date(), finishedAt: null, ...overrides });
}

describe('MatchTrackingService (Seguimiento del partido)', () => {
  let matches: RepositoryMock<Match>;
  let trackings: RepositoryMock<MatchTracking>;
  let positionsRepo: RepositoryMock<TrackedPosition>;
  let contracts: RepositoryMock<PlayerContract>;
  let ballsService: { findActiveOrFail: jest.Mock };
  let liveEvents: { broadcastTracking: jest.Mock };
  let service: MatchTrackingService;

  beforeEach(() => {
    matches = createRepositoryMock<Match>();
    matches.findOne.mockResolvedValue(MATCH);
    trackings = createRepositoryMock<MatchTracking>();
    trackings.findOne.mockResolvedValue(null);
    positionsRepo = createRepositoryMock<TrackedPosition>();
    positionsRepo.save.mockImplementation(((records: TrackedPosition[]) =>
      Promise.resolve(records.map((record, index) => ({ ...record, id: index + 1, recordedAt: new Date() })))) as never);
    contracts = createRepositoryMock<PlayerContract>();
    contracts.find.mockResolvedValue(CONTRACTS);
    ballsService = { findActiveOrFail: jest.fn().mockResolvedValue(BALL) };
    liveEvents = { broadcastTracking: jest.fn() };
    const positions = {
      findLatestByMatch: jest.fn().mockResolvedValue([]),
      findRecentByMatch: jest.fn().mockResolvedValue([]),
      countByMatch: jest.fn().mockResolvedValue(0),
    };
    const ballMapper = new BallMapper(new SportMapper());
    service = new MatchTrackingService(
      asRepository(matches),
      asRepository(trackings),
      asRepository(positionsRepo),
      asRepository(contracts),
      positions as unknown as TrackedPositionsRepository,
      ballsService as unknown as BallsService,
      ballMapper,
      new TrackingMapper(new TeamMapper(), ballMapper),
      liveEvents as unknown as LiveEventsGateway,
    );
  });

  it('getBoard muestra solo los jugadores del partido, diferenciados por equipo', async () => {
    const board = await service.getBoard(MATCH.id);

    expect(board.status).toBe(TrackingStatus.NOT_STARTED);
    expect(board.players).toEqual([
      expect.objectContaining({ id: STRIKER.id, side: 'HOME', name: 'Dayro Moreno' }),
      expect.objectContaining({ id: KEEPER.id, side: 'AWAY' }),
    ]);
  });

  it('start abre el seguimiento con la pelota del partido y avisa a las pizarras', async () => {
    await service.start(MATCH.id, { ballId: BALL.id });

    expect(trackings.save).toHaveBeenCalledWith(expect.objectContaining({ match: MATCH, ball: BALL, finishedAt: null }));
    expect(liveEvents.broadcastTracking).toHaveBeenCalledWith(expect.objectContaining({ matchId: MATCH.id, status: TrackingStatus.IN_PROGRESS }));
  });

  it('start con una pelota de otro deporte responde solicitud inválida', async () => {
    const otherSport = Object.assign(new Sport(), { id: 99, name: 'Baloncesto', active: true });
    ballsService.findActiveOrFail.mockResolvedValue({ ...BALL, sport: otherSport });

    await expect(service.start(MATCH.id, { ballId: BALL.id })).rejects.toThrow(BadRequestException);
  });

  it('start dos veces sobre el mismo partido responde conflicto', async () => {
    trackings.findOne.mockResolvedValue(tracking());

    await expect(service.start(MATCH.id, { ballId: BALL.id })).rejects.toThrow(ConflictException);
  });

  it('start de un partido cancelado responde solicitud inválida', async () => {
    matches.findOne.mockResolvedValue(buildMatch(PHASE, { status: MatchStatus.CANCELLED }));

    await expect(service.start(MATCH.id, { ballId: BALL.id })).rejects.toThrow(BadRequestException);
  });

  it('record guarda posiciones de jugadores y pelota asociadas al partido y las publica', async () => {
    trackings.findOne.mockResolvedValue(tracking());

    const saved = await service.record(MATCH.id, {
      positions: [
        { target: TrackingTarget.PLAYER, playerId: STRIKER.id, x: 40, y: 55.5 },
        { target: TrackingTarget.BALL, x: 41, y: 56 },
      ],
    });

    expect(saved).toEqual([
      expect.objectContaining({ target: TrackingTarget.PLAYER, playerId: STRIKER.id, ballId: null, x: 40, y: 55.5 }),
      expect.objectContaining({ target: TrackingTarget.BALL, playerId: null, ballId: BALL.id }),
    ]);
    const records = positionsRepo.save.mock.calls[0][0] as unknown as TrackedPosition[];
    expect(records.every((record) => record.match === MATCH)).toBe(true);
    expect(liveEvents.broadcastTracking).toHaveBeenCalledWith(expect.objectContaining({ positions: saved }));
  });

  it('record rechaza un jugador que no participa en el partido', async () => {
    trackings.findOne.mockResolvedValue(tracking());

    await expect(
      service.record(MATCH.id, { positions: [{ target: TrackingTarget.PLAYER, playerId: 999, x: 1, y: 1 }] }),
    ).rejects.toThrow('no participa en este partido');
    expect(positionsRepo.save).not.toHaveBeenCalled();
  });

  it('record sin seguimiento iniciado responde solicitud inválida', async () => {
    await expect(service.record(MATCH.id, { positions: [{ target: TrackingTarget.BALL, x: 1, y: 1 }] })).rejects.toThrow(
      'no ha empezado',
    );
  });

  it('finish cierra el seguimiento sin borrar posiciones y ya no acepta más registros', async () => {
    const current = tracking();
    trackings.findOne.mockResolvedValue(current);

    await service.finish(MATCH.id);

    expect(current.finishedAt).not.toBeNull();
    expect(positionsRepo.remove).not.toHaveBeenCalled();
    await expect(service.record(MATCH.id, { positions: [{ target: TrackingTarget.BALL, x: 1, y: 1 }] })).rejects.toThrow(
      'ya finalizó',
    );
  });
});
