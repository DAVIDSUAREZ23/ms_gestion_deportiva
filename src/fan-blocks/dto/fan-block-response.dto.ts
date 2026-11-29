import { FanPublicDto } from '../../fans/dto/fan-public.dto';

export class FanBlockResponseDto {
  id!: number;
  blockedFan!: FanPublicDto;
  createdAt!: string;
}
