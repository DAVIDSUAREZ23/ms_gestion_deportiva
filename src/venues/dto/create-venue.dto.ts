import { IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, Max, MaxLength, Min } from 'class-validator';
import { Trim, TrimToNull } from '../../common/transformers/trim.transformer';

export class CreateVenueDto {
  @Trim()
  @IsString({ message: 'El nombre debe ser texto' })
  @IsNotEmpty({ message: 'El nombre del escenario es obligatorio' })
  @MaxLength(120, { message: 'El nombre no puede superar 120 caracteres' })
  name!: string;

  @TrimToNull()
  @IsOptional()
  @IsString({ message: 'La ciudad debe ser texto' })
  @MaxLength(100, { message: 'La ciudad no puede superar 100 caracteres' })
  city?: string | null;

  @TrimToNull()
  @IsOptional()
  @IsString({ message: 'La dirección debe ser texto' })
  @MaxLength(200, { message: 'La dirección no puede superar 200 caracteres' })
  address?: string | null;

  @TrimToNull()
  @IsOptional()
  @IsString({ message: 'La descripción debe ser texto' })
  @MaxLength(500, { message: 'La descripción no puede superar 500 caracteres' })
  description?: string | null;

  @IsOptional()
  @IsInt({ message: 'La capacidad debe ser un número entero' })
  @Min(1, { message: 'La capacidad debe ser mayor que cero' })
  @Max(500000, { message: 'La capacidad no puede superar 500.000 personas' })
  capacity?: number | null;

  // Escenario que lo contiene; null o ausente para un escenario principal
  @IsOptional()
  @IsInt({ message: 'El escenario principal debe ser un id válido' })
  @IsPositive({ message: 'El escenario principal debe ser un id válido' })
  parentId?: number | null;
}
