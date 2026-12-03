import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { BallsService } from '../balls/balls.service';
import { Ball } from '../balls/entities/ball.entity';
import { BallMapper } from '../balls/mappers/ball.mapper';
import { toIsoDate } from '../common/utils/date.utils';
import { LiveEventsGateway } from '../gateways/live-events/live-events.gateway';
import { Match, MatchStatus } from '../matches/entities/match.entity';
import { PlayerContract } from '../player-contracts/entities/player-contract.entity';
import { Sport } from '../sports/entities/sport.entity';
import { RecordPositionsDto } from './dto/record-positions.dto';
import { StartTrackingDto } from './dto/start-tracking.dto';
import { PositionDto, TrackingBoardDto, TrackingStatus } from './dto/tracking-response.dto';
import { MatchTracking } from './entities/match-tracking.entity';
import { TrackedPosition, TrackingTarget } from './entities/tracked-position.entity';
import { TrackingMapper } from './mappers/tracking.mapper';
import { TrackedPositionsRepository } from './repositories/tracked-positions.repository';

const MATCH_RELATIONS = {
  phase: { tournament: { sport: { parent: true } } },
  homeTeam: true,
  awayTeam: true,
} as const;

export const DEFAULT_HISTORY_LIMIT = 300;
export const MAX_HISTORY_LIMIT = 2000;

// Seguimiento deportivo del partido (HU-GC-09): pizarra con la posición de los jugadores y de la pelota
@Injectable()
export class MatchTrackingService {
  constructor(
    @InjectRepository(Match) private readonly matchesRepository: Repository<Match>,
    @InjectRepository(MatchTracking) private readonly trackingsRepository: Repository<MatchTracking>,
    @InjectRepository(TrackedPosition) private readonly positionsRepository: Repository<TrackedPosition>,
    @InjectRepository(PlayerContract) private readonly contractsRepository: Repository<PlayerContract>,
    private readonly positions: TrackedPositionsRepository,
    private readonly ballsService: BallsService,
    private readonly ballMapper: BallMapper,
    private readonly trackingMapper: TrackingMapper,
    private readonly liveEvents: LiveEventsGateway,
  ) {}

  async getBoard(matchId: number): Promise<TrackingBoardDto> {
    const match = await this.findMatchOrFail(matchId);
    const [tracking, contracts, latest, totalRecords] = await Promise.all([
      this.findTracking(matchId),
      this.findParticipants(match),
      this.positions.findLatestByMatch(matchId),
      this.positions.countByMatch(matchId),
    ]);
    return this.trackingMapper.toBoardDto(match, tracking, contracts, latest, totalRecords);
  }

  // Abre el seguimiento con la pelota del partido; un partido se sigue una sola vez
  async start(matchId: number, dto: StartTrackingDto): Promise<TrackingBoardDto> {
    const match = await this.findMatchOrFail(matchId);
    if (match.status === MatchStatus.CANCELLED) {
      throw new BadRequestException('No se puede seguir un partido cancelado');
    }
    const existing = await this.findTracking(matchId);
    if (existing) {
      throw new ConflictException(
        existing.finishedAt ? 'El seguimiento de este partido ya finalizó' : 'El seguimiento de este partido ya está en curso',
      );
    }
    const ball = await this.ballsService.findActiveOrFail(dto.ballId);
    this.ensureBallFitsSport(ball, match.phase.tournament.sport);
    await this.trackingsRepository.save(Object.assign(new MatchTracking(), { match, ball, finishedAt: null }));
    this.publish(matchId, TrackingStatus.IN_PROGRESS, []);
    return this.getBoard(matchId);
  }

  // Termina el seguimiento sin borrar nada: solo deja de aceptar posiciones
  async finish(matchId: number): Promise<TrackingBoardDto> {
    const tracking = await this.findTrackingInProgressOrFail(matchId);
    tracking.finishedAt = new Date();
    await this.trackingsRepository.save(tracking);
    this.publish(matchId, TrackingStatus.FINISHED, []);
    return this.getBoard(matchId);
  }

  // Registra un lote de posiciones (del script de simulación o del administrador) y actualiza las pizarras abiertas
  async record(matchId: number, dto: RecordPositionsDto): Promise<PositionDto[]> {
    const tracking = await this.findTrackingInProgressOrFail(matchId);
    const participants = await this.findParticipants(tracking.match);
    const playersById = new Map(participants.map((contract) => [contract.player.id, contract.player]));

    const records = dto.positions.map((input) => {
      const record = new TrackedPosition();
      record.match = tracking.match;
      record.target = input.target;
      record.player = null;
      record.ball = null;
      record.x = input.x;
      record.y = input.y;
      if (input.target === TrackingTarget.BALL) {
        record.ball = tracking.ball;
        return record;
      }
      const player = playersById.get(input.playerId!);
      if (!player) {
        throw new BadRequestException(`El jugador ${input.playerId} no participa en este partido`);
      }
      record.player = player;
      return record;
    });

    const saved = await this.positionsRepository.save(records);
    const positions = saved.map((position) => this.trackingMapper.toPositionDto(position));
    this.publish(matchId, TrackingStatus.IN_PROGRESS, positions);
    return positions;
  }

  // Recorrido registrado: las últimas posiciones en orden cronológico
  async history(matchId: number, limit = DEFAULT_HISTORY_LIMIT): Promise<PositionDto[]> {
    await this.findMatchOrFail(matchId);
    const safeLimit = Math.min(Math.max(Math.trunc(limit) || DEFAULT_HISTORY_LIMIT, 1), MAX_HISTORY_LIMIT);
    const recent = await this.positions.findRecentByMatch(matchId, safeLimit);
    return recent.map((position) => this.trackingMapper.toPositionDto(position));
  }

  private async findMatchOrFail(id: number): Promise<Match> {
    const match = await this.matchesRepository.findOne({ where: { id }, relations: MATCH_RELATIONS });
    if (!match) {
      throw new NotFoundException(`Partido con id ${id} no encontrado`);
    }
    return match;
  }

  private findTracking(matchId: number): Promise<MatchTracking | null> {
    return this.trackingsRepository.findOne({
      where: { match: { id: matchId } },
      relations: { ball: true, match: MATCH_RELATIONS },
    });
  }

  private async findTrackingInProgressOrFail(matchId: number): Promise<MatchTracking> {
    const tracking = await this.findTracking(matchId);
    if (!tracking) {
      await this.findMatchOrFail(matchId);
      throw new BadRequestException('El seguimiento de este partido no ha empezado');
    }
    if (tracking.finishedAt) {
      throw new BadRequestException('El seguimiento de este partido ya finalizó');
    }
    return tracking;
  }

  // Jugadores con contrato vigente con alguno de los dos equipos en la fecha del partido
  private findParticipants(match: Match): Promise<PlayerContract[]> {
    const matchDay = toIsoDate(new Date(match.scheduledAt));
    const contractOnMatchDay = {
      team: { id: In([match.homeTeam.id, match.awayTeam.id]) },
      player: { active: true },
      startDate: LessThanOrEqual(matchDay),
      endDate: MoreThanOrEqual(matchDay),
    };
    return this.contractsRepository.find({
      where: [
        { ...contractOnMatchDay, releasedAt: IsNull() },
        { ...contractOnMatchDay, releasedAt: MoreThanOrEqual(new Date(`${matchDay}T00:00:00`)) },
      ],
      relations: { player: true, team: true },
      order: { team: { name: 'ASC' }, player: { person: { lastName: 'ASC' } } },
    });
  }

  // La pelota debe ser del deporte del torneo (o de su deporte principal, si el torneo es de un subdeporte)
  private ensureBallFitsSport(ball: Ball, sport: Sport): void {
    const allowed = [sport.id, sport.parent?.id].filter((id) => id !== undefined);
    if (!allowed.includes(ball.sport.id)) {
      throw new BadRequestException(`La pelota "${ball.code}" es de ${ball.sport.name}, no de ${sport.name}`);
    }
  }

  private publish(matchId: number, status: TrackingStatus, positions: PositionDto[]): void {
    this.liveEvents.broadcastTracking({ matchId, status, positions });
  }
}
