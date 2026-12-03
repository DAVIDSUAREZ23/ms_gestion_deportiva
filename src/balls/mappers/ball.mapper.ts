import { Injectable } from '@nestjs/common';
import { Sport } from '../../sports/entities/sport.entity';
import { SportMapper } from '../../sports/mappers/sport.mapper';
import { BallResponseDto, BallSummaryDto } from '../dto/ball-response.dto';
import { CreateBallDto } from '../dto/create-ball.dto';
import { UpdateBallDto } from '../dto/update-ball.dto';
import { Ball } from '../entities/ball.entity';

@Injectable()
export class BallMapper {
  constructor(private readonly sportMapper: SportMapper) {}

  toEntity(dto: CreateBallDto, sport: Sport): Ball {
    return Object.assign(new Ball(), {
      code: dto.code,
      brand: dto.brand ?? null,
      model: dto.model ?? null,
      sport,
    });
  }

  // Aplica solo los campos enviados; el deporte lo resuelve el servicio
  mergeEntity(ball: Ball, dto: UpdateBallDto): Ball {
    if (dto.code !== undefined) ball.code = dto.code;
    if (dto.brand !== undefined) ball.brand = dto.brand;
    if (dto.model !== undefined) ball.model = dto.model;
    return ball;
  }

  toSummaryDto(ball: Ball): BallSummaryDto {
    const description = [ball.brand, ball.model].filter(Boolean).join(' ');
    return { id: ball.id, code: ball.code, label: description ? `${ball.code} · ${description}` : ball.code };
  }

  toResponseDto(ball: Ball): BallResponseDto {
    return {
      ...this.toSummaryDto(ball),
      brand: ball.brand,
      model: ball.model,
      sport: this.sportMapper.toSummaryDto(ball.sport),
      active: ball.active,
    };
  }

  toResponseDtoList(balls: Ball[]): BallResponseDto[] {
    return balls.map((ball) => this.toResponseDto(ball));
  }
}
