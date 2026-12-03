import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { TicketStatus } from '../entities/ticket.entity';

// Un cupo está ocupado por un boleto pagado o por una reserva que aún no vence (el comprador está pagando en ePayco)
const OCCUPIES_SEAT = `(status = '${TicketStatus.ACTIVE}' OR (status = '${TicketStatus.PENDING_PAYMENT}' AND reservation_expires_at > NOW()))`;

// Consultas en SQL puro de boletería; la compra y cancelación usan Repository<Ticket>
@Injectable()
export class TicketsRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  // Cupos ocupados de un partido, agrupados por localidad
  async countActiveByMatchAndSection(matchId: number): Promise<Map<number, number>> {
    const rows = await this.dataSource.query(
      `SELECT section_id AS sectionId, COUNT(*) AS sold
       FROM tickets
       WHERE match_id = ? AND ${OCCUPIES_SEAT}
       GROUP BY section_id`,
      [matchId],
    );
    return new Map((rows as { sectionId: number; sold: string }[]).map((row) => [Number(row.sectionId), Number(row.sold)]));
  }

  // Cupos ocupados de una localidad en un partido, dentro de la transacción que bloquea la localidad
  async countOccupied(manager: EntityManager, matchId: number, sectionId: number): Promise<number> {
    const [row] = await manager.query(
      `SELECT COUNT(*) AS taken FROM tickets WHERE match_id = ? AND section_id = ? AND ${OCCUPIES_SEAT}`,
      [matchId, sectionId],
    );
    return Number((row as { taken: string }).taken);
  }
}
