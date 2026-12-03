import { VenueSummaryDto } from '../../venues/dto/venue-response.dto';

// Datos mínimos de una localidad para mostrarla dentro de un boleto
export class VenueSectionSummaryDto {
  id!: number;
  name!: string;
  price!: number;
}

export class VenueSectionResponseDto extends VenueSectionSummaryDto {
  venue!: VenueSummaryDto;
  capacity!: number;
  active!: boolean;
}

export class VenueSectionDetailResponseDto extends VenueSectionResponseDto {
  // Boletos vigentes vendidos en la localidad (entre todos los partidos)
  activeTickets!: number;
}
