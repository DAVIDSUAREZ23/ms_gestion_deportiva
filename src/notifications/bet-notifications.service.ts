import { Injectable, Logger } from '@nestjs/common';
import { Bet, BetStatus } from '../bets/entities/bet.entity';
import { BetSelection } from '../bets/entities/match-odd.entity';
import { NotificationsClient } from './notifications.client';

const SELECTION_LABELS: Record<BetSelection, string> = {
  [BetSelection.HOME]: 'gana el local',
  [BetSelection.DRAW]: 'empate',
  [BetSelection.AWAY]: 'gana el visitante',
};

const COP = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });

// Avisos al aficionado sobre sus apuestas (HU-GC-11): cuando se registra y cuando se liquida.
// Requiere la apuesta con su aficionado y su partido (equipos) cargados.
@Injectable()
export class BetNotificationsService {
  private readonly logger = new Logger(BetNotificationsService.name);

  constructor(private readonly notificationsClient: NotificationsClient) {}

  notifyPlaced(bet: Bet): void {
    this.deliver(bet, `Apuesta registrada ${bet.code}`, `Registramos tu apuesta para ${this.matchTitle(bet)}.`, [
      `Selección: ${SELECTION_LABELS[bet.selection]}`,
      `Valor apostado: ${COP.format(bet.amount)}`,
      `Cuota: ${bet.odds}`,
      `Pago posible: ${COP.format(bet.potentialPayout)}`,
    ]);
  }

  notifySettled(bet: Bet): void {
    const amount = COP.format(bet.settledAmount ?? 0);
    const outcome: Record<string, string> = {
      [BetStatus.WON]: `¡Ganaste! Se acreditaron ${amount} a tu monedero.`,
      [BetStatus.LOST]: 'Tu apuesta no acertó el resultado: el valor a pagar es $0.',
      [BetStatus.VOID]: `El partido se anuló: te devolvimos ${amount}.`,
      [BetStatus.CANCELLED]: `Cancelaste la apuesta: te devolvimos ${amount}.`,
    };
    this.deliver(bet, `Apuesta ${bet.code} liquidada`, outcome[bet.status] ?? 'Tu apuesta fue liquidada.', [
      `Partido: ${this.matchTitle(bet)}`,
      `Selección: ${SELECTION_LABELS[bet.selection]} · cuota ${bet.odds}`,
    ]);
  }

  private matchTitle(bet: Bet): string {
    return `${bet.match.homeTeam.name} vs ${bet.match.awayTeam.name}`;
  }

  // Sin esperar la respuesta: registrar o liquidar una apuesta no debe tardar por el correo
  private deliver(bet: Bet, subject: string, message: string, details: string[]): void {
    if (!bet.fan?.person.email) {
      this.logger.log(`[notificación] ${subject} → sin correo del aficionado`);
      return;
    }
    this.logger.log(`[notificación] ${subject} → ${bet.fan.person.email}`);
    void this.notificationsClient.sendMatchNotification({ recipients: [bet.fan.person.email], subject, message, details });
  }
}
