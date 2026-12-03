import { ConflictException } from '@nestjs/common';
import { SPORT } from '../common/testing/competition.fixtures';
import { asRepository, createRepositoryMock, RepositoryMock } from '../common/testing/repository.mock';
import { MatchTracking } from '../match-tracking/entities/match-tracking.entity';
import { Sport } from '../sports/entities/sport.entity';
import { SportMapper } from '../sports/mappers/sport.mapper';
import { SportsService } from '../sports/sports.service';
import { BallsService } from './balls.service';
import { Ball } from './entities/ball.entity';
import { BallMapper } from './mappers/ball.mapper';

const BALL = Object.assign(new Ball(), { id: 1, code: 'BAL-001', brand: 'Golty', model: 'Pro', sport: SPORT, active: true });

describe('BallsService (Pelotas)', () => {
  let balls: RepositoryMock<Ball>;
  let trackings: RepositoryMock<MatchTracking>;
  let sportsService: { findActiveOrFail: jest.Mock };
  let service: BallsService;

  beforeEach(() => {
    balls = createRepositoryMock<Ball>();
    trackings = createRepositoryMock<MatchTracking>();
    sportsService = { findActiveOrFail: jest.fn().mockResolvedValue(SPORT) };
    service = new BallsService(
      asRepository(balls),
      asRepository(trackings),
      sportsService as unknown as SportsService,
      new BallMapper(new SportMapper()),
    );
  });

  it('create registra la pelota con su deporte y una etiqueta legible', async () => {
    const created = await service.create({ code: 'BAL-001', brand: 'Golty', model: 'Pro', sportId: SPORT.id });

    expect(created.label).toBe('BAL-001 · Golty Pro');
    expect(created.sport.name).toBe('Fútbol');
  });

  it('create con un código repetido responde conflicto', async () => {
    balls.existsBy.mockResolvedValue(true);

    await expect(service.create({ code: 'BAL-001', sportId: SPORT.id })).rejects.toThrow(ConflictException);
  });

  it('remove de una pelota usada en partidos responde conflicto y sugiere desactivarla', async () => {
    balls.findOne.mockResolvedValue(BALL);
    trackings.existsBy.mockResolvedValue(true);

    await expect(service.remove(BALL.id)).rejects.toThrow('Puedes desactivarla');
    expect(balls.remove).not.toHaveBeenCalled();
  });

  it('update no cambia el deporte de una pelota ya usada', async () => {
    balls.findOne.mockResolvedValue({ ...BALL });
    trackings.existsBy.mockResolvedValue(true);

    await expect(service.update(BALL.id, { sportId: 2 })).rejects.toThrow(ConflictException);
  });

  it('update cambia el deporte de una pelota sin uso', async () => {
    const basketball = Object.assign(new Sport(), { id: 2, name: 'Baloncesto', active: true });
    balls.findOne.mockResolvedValue({ ...BALL });
    sportsService.findActiveOrFail.mockResolvedValue(basketball);

    const updated = await service.update(BALL.id, { sportId: 2 });

    expect(updated.sport.name).toBe('Baloncesto');
  });
});
