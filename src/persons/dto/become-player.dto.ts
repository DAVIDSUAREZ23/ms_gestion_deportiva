import { IsOptional, IsString, MaxLength } from 'class-validator';
import { TrimToNull } from '../../common/transformers/trim.transformer';

// Datos propios del perfil de jugador (clase hija); los comunes ya están en la persona
export class BecomePlayerDto {
  @TrimToNull()
  @IsOptional()
  @IsString({ message: 'La posición debe ser texto' })
  @MaxLength(50, { message: 'La posición no puede superar 50 caracteres' })
  position?: string | null;

  @TrimToNull()
  @IsOptional()
  @IsString({ message: 'La nacionalidad debe ser texto' })
  @MaxLength(60, { message: 'La nacionalidad no puede superar 60 caracteres' })
  nationality?: string | null;
}
