import { SportSummaryDto } from '../../sports/dto/sport-response.dto';

// Datos mínimos de una pelota para mostrarla en la pizarra de un partido
export class BallSummaryDto {
  id!: number;
  code!: string;
  label!: string;
}

export class BallResponseDto extends BallSummaryDto {
  brand!: string | null;
  model!: string | null;
  sport!: SportSummaryDto;
  active!: boolean;
}
