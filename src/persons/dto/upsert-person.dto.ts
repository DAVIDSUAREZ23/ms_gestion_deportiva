import { IsDateString, IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Trim, TrimToNull } from '../../common/transformers/trim.transformer';

// Datos personales comunes (clase padre). El usuario sale del JWT, nunca del cuerpo.
export class UpsertPersonDto {
  @Trim()
  @IsString({ message: 'Los nombres deben ser texto' })
  @IsNotEmpty({ message: 'Los nombres son obligatorios' })
  @MaxLength(80, { message: 'Los nombres no pueden superar 80 caracteres' })
  firstName!: string;

  @Trim()
  @IsString({ message: 'Los apellidos deben ser texto' })
  @IsNotEmpty({ message: 'Los apellidos son obligatorios' })
  @MaxLength(80, { message: 'Los apellidos no pueden superar 80 caracteres' })
  lastName!: string;

  // El correo con el que se registró en la plataforma
  @Trim()
  @IsEmail({}, { message: 'El correo no es válido' })
  @MaxLength(120, { message: 'El correo no puede superar 120 caracteres' })
  email!: string;

  @TrimToNull()
  @IsOptional()
  @Matches(/^[0-9+()\s-]{7,20}$/, { message: 'El teléfono debe tener entre 7 y 20 dígitos' })
  phone?: string | null;

  // Obligatorio para completar el perfil de jugador
  @TrimToNull()
  @IsOptional()
  @Matches(/^[0-9A-Za-z-]{5,20}$/, { message: 'El documento debe tener entre 5 y 20 letras o números' })
  documentNumber?: string | null;

  // Obligatoria para completar el perfil de jugador (AAAA-MM-DD)
  @TrimToNull()
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'La fecha de nacimiento debe tener el formato AAAA-MM-DD' })
  birthDate?: string | null;
}
