import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsInt, IsNumber, IsPositive, Max, Min, ValidateIf, ValidateNested } from 'class-validator';
import { TrackingTarget } from '../entities/tracked-position.entity';

export const MAX_POSITIONS_PER_REQUEST = 60;

export class PositionInputDto {
  @IsEnum(TrackingTarget, { message: 'target debe ser PLAYER o BALL' })
  target!: TrackingTarget;

  // Obligatorio cuando la posición es de un jugador
  @ValidateIf((position: PositionInputDto) => position.target === TrackingTarget.PLAYER)
  @IsInt({ message: 'Indica el jugador de la posición' })
  @IsPositive({ message: 'Indica el jugador de la posición' })
  playerId?: number;

  @IsNumber({}, { message: 'x debe ser un número' })
  @Min(0, { message: 'x debe estar entre 0 y 100' })
  @Max(100, { message: 'x debe estar entre 0 y 100' })
  x!: number;

  @IsNumber({}, { message: 'y debe ser un número' })
  @Min(0, { message: 'y debe estar entre 0 y 100' })
  @Max(100, { message: 'y debe estar entre 0 y 100' })
  y!: number;
}

// Lote de posiciones de un mismo instante (jugadores y/o pelota)
export class RecordPositionsDto {
  @IsArray({ message: 'positions debe ser una lista' })
  @ArrayMinSize(1, { message: 'Envía al menos una posición' })
  @ArrayMaxSize(MAX_POSITIONS_PER_REQUEST, { message: `Envía máximo ${MAX_POSITIONS_PER_REQUEST} posiciones por solicitud` })
  @ValidateNested({ each: true })
  @Type(() => PositionInputDto)
  positions!: PositionInputDto[];
}
