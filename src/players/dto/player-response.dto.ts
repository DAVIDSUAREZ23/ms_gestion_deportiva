// Datos mínimos de un jugador para mostrarlo dentro de otros recursos
export class PlayerSummaryDto {
  id!: number;
  documentNumber!: string;
  fullName!: string;
  position!: string | null;
  active!: boolean;
}

export class PlayerResponseDto extends PlayerSummaryDto {
  // Persona (clase padre) a la que pertenece el perfil de jugador
  personId!: number;
  hasAccount!: boolean;
  firstName!: string;
  lastName!: string;
  birthDate!: string;
  nationality!: string | null;
  email!: string | null;
  phone!: string | null;
}
