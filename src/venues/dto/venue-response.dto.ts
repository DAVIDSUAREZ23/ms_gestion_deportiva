// Datos mínimos de un escenario para mostrarlo dentro de un partido
export class VenueSummaryDto {
  id!: number;
  name!: string;
  city!: string | null;
}

export class VenueResponseDto extends VenueSummaryDto {
  address!: string | null;
  description!: string | null;
  capacity!: number | null;
  active!: boolean;
  parentId!: number | null;
  // Nombre del escenario que lo contiene, cuando se cargó la relación
  parentName!: string | null;
}

// Detalle de un escenario: sus subescenarios y cuánta información tiene asociada
export class VenueDetailResponseDto extends VenueResponseDto {
  subVenues!: VenueResponseDto[];
  sectionsCount!: number;
  tournamentsCount!: number;
  matchesCount!: number;
}
