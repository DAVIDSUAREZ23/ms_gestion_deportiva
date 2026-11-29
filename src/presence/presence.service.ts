import { Injectable } from '@nestjs/common';
import { PresenceResponseDto } from './dto/presence-response.dto';
import { FanPresencesRepository } from './repositories/fan-presences.repository';

// Presencia en memoria por proceso. Si el microservicio escala horizontalmente,
// este mapa debe reemplazarse por un almacén compartido (Redis).
@Injectable()
export class PresenceService {
  private readonly onlineSockets = new Map<number, number>();

  constructor(private readonly presencesRepository: FanPresencesRepository) {}

  markConnected(fanId: number): void {
    this.onlineSockets.set(fanId, (this.onlineSockets.get(fanId) ?? 0) + 1);
  }

  // Devuelve la fecha de última conexión solo cuando se cierra la última sesión del aficionado.
  async markDisconnected(fanId: number): Promise<Date | null> {
    const current = this.onlineSockets.get(fanId) ?? 0;
    if (current > 1) {
      this.onlineSockets.set(fanId, current - 1);
      return null;
    }
    this.onlineSockets.delete(fanId);
    const lastSeenAt = new Date();
    await this.presencesRepository.saveLastSeen(fanId, lastSeenAt);
    return lastSeenAt;
  }

  isOnline(fanId: number): boolean {
    return (this.onlineSockets.get(fanId) ?? 0) > 0;
  }

  async getPresence(fanId: number): Promise<PresenceResponseDto> {
    const presence = await this.presencesRepository.findByFanId(fanId);
    return {
      fanId,
      online: this.isOnline(fanId),
      lastSeenAt: presence?.lastSeenAt?.toISOString() ?? null,
    };
  }

  async getPresences(fanIds: number[]): Promise<Map<number, PresenceResponseDto>> {
    const entries = await Promise.all(fanIds.map(async (fanId) => [fanId, await this.getPresence(fanId)] as const));
    return new Map(entries);
  }
}
