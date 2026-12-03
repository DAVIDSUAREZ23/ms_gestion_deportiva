import { ForbiddenException } from '@nestjs/common';
import type { Socket } from 'socket.io';
import { SecurityPermissionsClient } from '../common/security/security-permissions.client';
import { TrackingTarget } from './entities/tracked-position.entity';
import { MatchTrackingService } from './match-tracking.service';
import { TrackingGateway } from './tracking.gateway';

function socket(token = 'jwt-del-admin'): Socket {
  return {
    id: 's1',
    data: {},
    handshake: { auth: { token }, headers: {} },
    emit: jest.fn(),
    disconnect: jest.fn(),
  } as unknown as Socket;
}

describe('TrackingGateway (coordenadas por WebSocket, HU-GC-09)', () => {
  let tracking: { record: jest.Mock; getBoard: jest.Mock; start: jest.Mock; finish: jest.Mock };
  let permissions: { authorize: jest.Mock };
  let gateway: TrackingGateway;

  beforeEach(() => {
    tracking = {
      record: jest.fn().mockResolvedValue([{}, {}]),
      getBoard: jest.fn().mockResolvedValue({ status: 'IN_PROGRESS' }),
      start: jest.fn(),
      finish: jest.fn(),
    };
    permissions = { authorize: jest.fn().mockResolvedValue(1) };
    gateway = new TrackingGateway(tracking as unknown as MatchTrackingService, permissions as unknown as SecurityPermissionsClient);
  });

  it('una conexión sin token se rechaza', () => {
    const client = socket('');

    gateway.handleConnection(client);

    expect(client.disconnect).toHaveBeenCalledWith(true);
  });

  it('tracking.positions guarda las coordenadas con el mismo permiso del endpoint REST', async () => {
    const ack = await gateway.positions(socket(), {
      matchId: 17,
      positions: [
        { target: TrackingTarget.PLAYER, playerId: 3, x: 10, y: 20 },
        { target: TrackingTarget.BALL, x: 11, y: 21 },
      ],
    });

    expect(permissions.authorize).toHaveBeenCalledWith('jwt-del-admin', 'POST', '/api/matches/17/positions');
    expect(tracking.record).toHaveBeenCalledWith(17, expect.objectContaining({ positions: expect.any(Array) }));
    expect(ack).toEqual({ ok: true, data: { saved: 2 } });
  });

  it('el permiso se consulta una sola vez por conexión y partido', async () => {
    const client = socket();
    const body = { matchId: 17, positions: [{ target: TrackingTarget.BALL, x: 1, y: 1 }] };

    await gateway.positions(client, body);
    await gateway.positions(client, body);

    expect(permissions.authorize).toHaveBeenCalledTimes(1);
    expect(tracking.record).toHaveBeenCalledTimes(2);
  });

  it('coordenadas fuera del campo responden 400 sin guardar', async () => {
    const ack = await gateway.positions(socket(), { matchId: 17, positions: [{ target: TrackingTarget.BALL, x: 150, y: 1 }] });

    expect(ack).toEqual(expect.objectContaining({ ok: false, status: 400 }));
    expect(tracking.record).not.toHaveBeenCalled();
  });

  it('un usuario sin permiso recibe 403', async () => {
    permissions.authorize.mockRejectedValue(new ForbiddenException('No tienes permiso para realizar esta acción'));

    const ack = await gateway.board(socket(), { matchId: 17 });

    expect(ack).toEqual({ ok: false, status: 403, message: 'No tienes permiso para realizar esta acción' });
  });
});
