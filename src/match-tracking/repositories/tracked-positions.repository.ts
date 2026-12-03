import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { TrackedPosition } from '../entities/tracked-position.entity';

const WITH_TARGETS = { player: true, ball: true } as const;

// Consultas de posiciones que no resuelve un find simple
@Injectable()
export class TrackedPositionsRepository {
  constructor(@InjectRepository(TrackedPosition) private readonly positionsRepository: Repository<TrackedPosition>) {}

  // Último registro de cada jugador y de la pelota del partido
  async findLatestByMatch(matchId: number): Promise<TrackedPosition[]> {
    const rows: { id: number }[] = await this.positionsRepository.query(
      `SELECT MAX(id) AS id
       FROM match_positions
       WHERE match_id = ?
       GROUP BY target, COALESCE(player_id, 0)`,
      [matchId],
    );
    if (rows.length === 0) return [];
    return this.positionsRepository.find({ where: { id: In(rows.map((row) => Number(row.id))) }, relations: WITH_TARGETS });
  }

  // Los últimos registros del partido en orden cronológico (para dibujar el recorrido)
  async findRecentByMatch(matchId: number, limit: number): Promise<TrackedPosition[]> {
    const recent = await this.positionsRepository.find({
      where: { match: { id: matchId } },
      relations: WITH_TARGETS,
      order: { id: 'DESC' },
      take: limit,
    });
    return recent.reverse();
  }

  countByMatch(matchId: number): Promise<number> {
    return this.positionsRepository.countBy({ match: { id: matchId } });
  }
}
