import { IsInt, Min } from 'class-validator';

export class CreateFriendRequestDto {
  @IsInt({ message: 'El aficionado debe ser un id numérico' })
  @Min(1, { message: 'El aficionado debe ser un id válido' })
  addresseeFanId!: number;
}
