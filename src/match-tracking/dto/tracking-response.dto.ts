import { BallSummaryDto } from '../../balls/dto/ball-response.dto';
import { MatchStatus } from '../../matches/entities/match.entity';
import { TeamSummaryDto } from '../../teams/dto/team-response.dto';
import { TrackingTarget } from '../entities/tracked-position.entity';

export enum TrackingStatus {
  NOT_STARTED = 'NOT_STARTED',
  IN_PROGRESS = 'IN_PROGRESS',
  FINISHED = 'FINISHED',
}

export type TeamSide = 'HOME' | 'AWAY';

// Jugador que participa en el partido (contrato vigente con uno de los dos equipos en la fecha del partido)
export class TrackingPlayerDto {
  id!: number;
  name!: string;
  position!: string | null;
  teamId!: number;
  side!: TeamSide;
}

export class PositionDto {
  target!: TrackingTarget;
  playerId!: number | null;
  ballId!: number | null;
  x!: number;
  y!: number;
  recordedAt!: string;
}

// Todo lo que necesita la pizarra para dibujar el partido
export class TrackingBoardDto {
  match!: {
    id: number;
    tournamentName: string;
    sportName: string;
    homeTeam: TeamSummaryDto;
    awayTeam: TeamSummaryDto;
    scheduledAt: string;
    status: MatchStatus;
    homeScore: number | null;
    awayScore: number | null;
  };
  status!: TrackingStatus;
  ball!: BallSummaryDto | null;
  startedAt!: string | null;
  finishedAt!: string | null;
  players!: TrackingPlayerDto[];
  // Última posición conocida de cada jugador y de la pelota
  latest!: PositionDto[];
  totalRecords!: number;
}

// Evento en tiempo real que reciben las pizarras abiertas
export class TrackingUpdateDto {
  matchId!: number;
  status!: TrackingStatus;
  positions!: PositionDto[];
}
