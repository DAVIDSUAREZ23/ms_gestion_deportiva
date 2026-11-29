import { Injectable } from '@nestjs/common';
import { FanPublicDto } from '../../fans/dto/fan-public.dto';
import { FanBlockResponseDto } from '../dto/fan-block-response.dto';
import { FanBlock } from '../entities/fan-block.entity';

@Injectable()
export class FanBlockMapper {
  toResponseDto(block: FanBlock, blockedFan: FanPublicDto): FanBlockResponseDto {
    return {
      id: block.id,
      blockedFan,
      createdAt: (block.createdAt ?? new Date()).toISOString(),
    };
  }
}
