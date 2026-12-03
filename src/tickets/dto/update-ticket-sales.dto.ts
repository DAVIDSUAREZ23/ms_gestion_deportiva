import { IsBoolean } from 'class-validator';

// Abre o cierra la venta de boletos de un partido
export class UpdateTicketSalesDto {
  @IsBoolean({ message: 'Indica si la venta queda habilitada (true) o cerrada (false)' })
  enabled!: boolean;
}
