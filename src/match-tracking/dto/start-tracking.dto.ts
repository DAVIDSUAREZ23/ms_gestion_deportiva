import { IsInt, IsPositive } from 'class-validator';

// Inicia el seguimiento de un partido con la pelota que se usará
export class StartTrackingDto {
  @IsInt({ message: 'Selecciona la pelota del partido' })
  @IsPositive({ message: 'Selecciona la pelota del partido' })
  ballId!: number;
}
