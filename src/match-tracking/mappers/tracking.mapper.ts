import { Injectable } from '@nestjs/common';
import { BallMapper } from '../../balls/mappers/ball.mapper';
import { Match } from '../../matches/entities/match.entity';
import { PlayerContract } from '../../player-contracts/entities/player-contract.entity';
import { TeamMapper } from '../../teams/mappers/team.mapper';
import { PositionDto, TrackingBoardDto, TrackingPlayerDto, TrackingStatus } from '../dto/tracking-response.dto';
import { MatchTracking } from '../entities/match-tracking.entity';
import { TrackedPosition } from '../entities/tracked-position.entity';

@Injectable()
export class TrackingMapper {
  constructor(
    private readonly teamMapper: TeamMapper,
    private readonly ballMapper: BallMapper,
  ) {}

  statusOf(tracking: MatchTracking | null): TrackingStatus {
    if (!tracking) return TrackingStatus.NOT_STARTED;
    return tracking.finishedAt ? TrackingStatus.FINISHED : TrackingStatus.IN_PROGRESS;
  }

  // Requiere el partido con su torneo (y deporte) y sus equipos cargados
  toBoardDto(
    match: Match,
    tracking: MatchTracking | null,
    contracts: PlayerContract[],
    latest: TrackedPosition[],
    totalRecords: number,
  ): TrackingBoardDto {
    return {
      match: {
        id: match.id,
        tournamentName: match.phase.tournament.name,
        sportName: match.phase.tournament.sport?.name ?? '',
        homeTeam: this.teamMapper.toSummaryDto(match.homeTeam),
        awayTeam: this.teamMapper.toSummaryDto(match.awayTeam),
        scheduledAt: new Date(match.scheduledAt).toISOString(),
        status: match.status,
        homeScore: match.homeScore,
        awayScore: match.awayScore,
      },
      status: this.statusOf(tracking),
      ball: tracking ? this.ballMapper.toSummaryDto(tracking.ball) : null,
      startedAt: tracking ? new Date(tracking.startedAt).toISOString() : null,
      finishedAt: tracking?.finishedAt ? new Date(tracking.finishedAt).toISOString() : null,
      players: contracts.map((contract) => this.toPlayerDto(match, contract)),
      latest: latest.map((position) => this.toPositionDto(position)),
      totalRecords,
    };
  }

  toPlayerDto(match: Match, contract: PlayerContract): TrackingPlayerDto {
    const { player, team } = contract;
    return {
      id: player.id,
      name: `${player.person.firstName} ${player.person.lastName}`,
      position: player.position,
      teamId: team.id,
      side: team.id === match.homeTeam.id ? 'HOME' : 'AWAY',
    };
  }

  toPositionDto(position: TrackedPosition): PositionDto {
    return {
      target: position.target,
      playerId: position.player?.id ?? null,
      ballId: position.ball?.id ?? null,
      x: position.x,
      y: position.y,
      recordedAt: new Date(position.recordedAt ?? new Date()).toISOString(),
    };
  }
}
