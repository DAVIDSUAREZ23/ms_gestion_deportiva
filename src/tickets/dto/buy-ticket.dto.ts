import { IsInt, Min } from 'class-validator';

// El aficionado sale del JWT; elige el partido, la localidad y con cuál de sus métodos paga
export class BuyTicketDto {
  @IsInt({ message: 'El partido debe ser un id numérico' })
  @Min(1, { message: 'El partido debe ser un id válido' })
  matchId!: number;

  @IsInt({ message: 'La localidad debe ser un id numérico' })
  @Min(1, { message: 'La localidad debe ser un id válido' })
  sectionId!: number;

  @IsInt({ message: 'Selecciona uno de tus métodos de pago' })
  @Min(1, { message: 'Selecciona uno de tus métodos de pago' })
  fanPaymentMethodId!: number;
}
