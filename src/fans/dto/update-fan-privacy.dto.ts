import { IsBoolean } from 'class-validator';

// Preferencia del aficionado sobre recibir mensajes de desconocidos
export class UpdateFanPrivacyDto {
  @IsBoolean({ message: 'La preferencia debe ser verdadero o falso' })
  allowStrangerMessages!: boolean;
}
