import { FanResponseDto } from '../../fans/dto/fan-response.dto';
import { PlayerResponseDto } from '../../players/dto/player-response.dto';

export class PersonResponseDto {
  id!: number;
  userId!: number | null;
  documentNumber!: string | null;
  firstName!: string;
  lastName!: string;
  fullName!: string;
  birthDate!: string | null;
  email!: string | null;
  phone!: string | null;
}

// Perfil completo de quien inició sesión: la persona y sus perfiles hijos (cada uno puede faltar)
export class MyProfileResponseDto {
  person!: PersonResponseDto;
  fan!: FanResponseDto | null;
  player!: PlayerResponseDto | null;
  // Tipos de perfil que tiene: HINCHA y/o JUGADOR
  roles!: ('HINCHA' | 'JUGADOR')[];
}
