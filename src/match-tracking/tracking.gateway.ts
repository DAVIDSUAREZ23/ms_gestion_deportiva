import { HttpException, Logger } from '@nestjs/common';
import { ConnectedSocket, MessageBody, OnGatewayConnection, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Socket } from 'socket.io';
import { SecurityPermissionsClient } from '../common/security/security-permissions.client';
import { RecordPositionsDto } from './dto/record-positions.dto';
import { StartTrackingDto } from './dto/start-tracking.dto';
import { MatchTrackingService } from './match-tracking.service';

type MatchEvent = { matchId?: unknown };
type Ack<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

/**
 * Canal Socket.IO del seguimiento del partido (HU-GC-09), namespace /tracking.
 * Por aquí el script de Python que simula el rastreo envía las coordenadas; el servidor las guarda y las
 * retransmite a las pizarras abiertas (evento "match_tracking" de LiveEventsGateway).
 * Cada evento se autoriza con el JWT del handshake y el mismo permiso de su endpoint REST.
 */
@WebSocketGateway({
  namespace: 'tracking',
  cors: { origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(',') },
})
export class TrackingGateway implements OnGatewayConnection {
  private readonly logger = new Logger(TrackingGateway.name);

  constructor(
    private readonly trackingService: MatchTrackingService,
    private readonly permissions: SecurityPermissionsClient,
  ) {}

  handleConnection(client: Socket): void {
    if (!this.tokenOf(client)) {
      client.emit('tracking.error', { message: 'Falta el token de acceso' });
      client.disconnect(true);
      return;
    }
    this.logger.log(`Rastreador conectado: ${client.id}`);
  }

  // Estado de la pizarra (jugadores del partido, pelota y últimas posiciones)
  @SubscribeMessage('tracking.board')
  board(@ConnectedSocket() client: Socket, @MessageBody() body: MatchEvent) {
    return this.handle(client, body, 'GET', 'tracking', (matchId) => this.trackingService.getBoard(matchId));
  }

  @SubscribeMessage('tracking.start')
  start(@ConnectedSocket() client: Socket, @MessageBody() body: MatchEvent & Partial<StartTrackingDto>) {
    return this.handle(client, body, 'POST', 'tracking', async (matchId) =>
      this.trackingService.start(matchId, await this.validated(StartTrackingDto, body)),
    );
  }

  // Lote de coordenadas de jugadores y pelota
  @SubscribeMessage('tracking.positions')
  positions(@ConnectedSocket() client: Socket, @MessageBody() body: MatchEvent & Partial<RecordPositionsDto>) {
    return this.handle(client, body, 'POST', 'positions', async (matchId) => {
      const saved = await this.trackingService.record(matchId, await this.validated(RecordPositionsDto, body));
      return { saved: saved.length };
    });
  }

  @SubscribeMessage('tracking.finish')
  finish(@ConnectedSocket() client: Socket, @MessageBody() body: MatchEvent) {
    return this.handle(client, body, 'PATCH', 'tracking/finish', (matchId) => this.trackingService.finish(matchId));
  }

  // Autoriza (con caché por conexión) y ejecuta; el resultado vuelve como acuse de recibo al emisor
  private async handle<T>(client: Socket, body: MatchEvent, method: string, path: string, action: (matchId: number) => Promise<T>): Promise<Ack<T>> {
    try {
      const matchId = Number(body?.matchId);
      if (!Number.isInteger(matchId) || matchId <= 0) {
        return { ok: false, status: 400, message: 'Indica el partido (matchId)' };
      }
      await this.authorize(client, method, `/api/matches/${matchId}/${path}`);
      return { ok: true, data: await action(matchId) };
    } catch (error) {
      if (error instanceof HttpException) {
        const response = error.getResponse() as { message?: string | string[] } | string;
        const message = typeof response === 'string' ? response : response.message;
        return { ok: false, status: error.getStatus(), message: Array.isArray(message) ? message.join(', ') : (message ?? error.message) };
      }
      this.logger.error(`Error en el canal de seguimiento: ${(error as Error).message}`);
      return { ok: false, status: 500, message: 'Error interno del servidor' };
    }
  }

  private async authorize(client: Socket, method: string, url: string): Promise<void> {
    const granted: Set<string> = (client.data.granted ??= new Set<string>());
    const key = `${method} ${url}`;
    if (granted.has(key)) return;
    client.data.userId = await this.permissions.authorize(this.tokenOf(client), method, url);
    granted.add(key);
  }

  private async validated<T extends object>(type: new () => T, body: unknown): Promise<T> {
    const dto = plainToInstance(type, body);
    const errors = await validate(dto, { whitelist: true });
    if (errors.length > 0) {
      const messages = errors.flatMap((e) => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(childMessages)]);
      throw new HttpException(messages.join(', ') || 'Datos de entrada no válidos', 400);
    }
    return dto;
  }

  private tokenOf(client: Socket): string {
    const auth = client.handshake.auth as { token?: string } | undefined;
    const header = client.handshake.headers.authorization;
    const raw = auth?.token ?? (typeof header === 'string' ? header : '');
    return raw.replace(/^Bearer\s+/i, '').trim();
  }
}

function childMessages(error: { constraints?: Record<string, string>; children?: unknown[] }): string[] {
  return [
    ...Object.values(error.constraints ?? {}),
    ...((error.children ?? []) as { constraints?: Record<string, string>; children?: unknown[] }[]).flatMap(childMessages),
  ];
}
