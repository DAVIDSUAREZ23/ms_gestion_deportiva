import { IsInt, Min } from 'class-validator';

export class CreateFanBlockDto {
  @IsInt({ message: 'El aficionado a bloquear debe ser un id numérico' })
  @Min(1, { message: 'El aficionado a bloquear debe ser un id válido' })
  blockedFanId!: number;
}
