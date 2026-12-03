import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { UpdateStatusDto } from '../common/dto/update-status.dto';
import { MatchTracking } from '../match-tracking/entities/match-tracking.entity';
import { SportsService } from '../sports/sports.service';
import { BallResponseDto } from './dto/ball-response.dto';
import { CreateBallDto } from './dto/create-ball.dto';
import { UpdateBallDto } from './dto/update-ball.dto';
import { Ball } from './entities/ball.entity';
import { BallMapper } from './mappers/ball.mapper';

const WITH_SPORT = { sport: true } as const;

// Catálogo de pelotas (HU-GC-09): cada partido seguido en la pizarra usa una pelota registrada aquí
@Injectable()
export class BallsService {
  constructor(
    @InjectRepository(Ball) private readonly ballsRepository: Repository<Ball>,
    @InjectRepository(MatchTracking) private readonly trackingsRepository: Repository<MatchTracking>,
    private readonly sportsService: SportsService,
    private readonly ballMapper: BallMapper,
  ) {}

  async create(dto: CreateBallDto): Promise<BallResponseDto> {
    await this.ensureCodeIsAvailable(dto.code);
    const sport = await this.sportsService.findActiveOrFail(dto.sportId);
    const saved = await this.ballsRepository.save(this.ballMapper.toEntity(dto, sport));
    return this.ballMapper.toResponseDto(saved);
  }

  async findAll(sportId?: number): Promise<BallResponseDto[]> {
    const balls = await this.ballsRepository.find({
      where: sportId ? { sport: { id: sportId } } : {},
      relations: WITH_SPORT,
      order: { code: 'ASC' },
    });
    return this.ballMapper.toResponseDtoList(balls);
  }

  async findOne(id: number): Promise<BallResponseDto> {
    return this.ballMapper.toResponseDto(await this.findOrFail(id));
  }

  async update(id: number, dto: UpdateBallDto): Promise<BallResponseDto> {
    const ball = await this.findOrFail(id);
    if (dto.code !== undefined) {
      await this.ensureCodeIsAvailable(dto.code, id);
    }
    if (dto.sportId !== undefined && dto.sportId !== ball.sport.id) {
      await this.ensureNeverUsed(ball, 'cambiar su deporte');
      ball.sport = await this.sportsService.findActiveOrFail(dto.sportId);
    }
    const saved = await this.ballsRepository.save(this.ballMapper.mergeEntity(ball, dto));
    return this.ballMapper.toResponseDto(saved);
  }

  async updateStatus(id: number, dto: UpdateStatusDto): Promise<BallResponseDto> {
    const ball = await this.findOrFail(id);
    ball.active = dto.active;
    return this.ballMapper.toResponseDto(await this.ballsRepository.save(ball));
  }

  // Una pelota usada en partidos conserva el historial de seguimiento: no se elimina, se desactiva
  async remove(id: number): Promise<{ message: string }> {
    const ball = await this.findOrFail(id);
    await this.ensureNeverUsed(ball, 'eliminarla');
    await this.ballsRepository.remove(ball);
    return { message: `Pelota "${ball.code}" eliminada correctamente` };
  }

  async findOrFail(id: number): Promise<Ball> {
    const ball = await this.ballsRepository.findOne({ where: { id }, relations: WITH_SPORT });
    if (!ball) {
      throw new NotFoundException(`Pelota con id ${id} no encontrada`);
    }
    return ball;
  }

  // Usado por el seguimiento: la pelota debe existir y estar activa
  async findActiveOrFail(id: number): Promise<Ball> {
    const ball = await this.findOrFail(id);
    if (!ball.active) {
      throw new BadRequestException(`La pelota "${ball.code}" está inactiva`);
    }
    return ball;
  }

  private async ensureNeverUsed(ball: Ball, action: string): Promise<void> {
    if (await this.trackingsRepository.existsBy({ ball: { id: ball.id } })) {
      throw new ConflictException(`La pelota "${ball.code}" ya se usó en partidos: no se puede ${action}. Puedes desactivarla.`);
    }
  }

  private async ensureCodeIsAvailable(code: string, excludeId?: number): Promise<void> {
    const taken = await this.ballsRepository.existsBy({
      code,
      ...(excludeId !== undefined && { id: Not(excludeId) }),
    });
    if (taken) {
      throw new ConflictException(`Ya existe una pelota con el código "${code}"`);
    }
  }
}
