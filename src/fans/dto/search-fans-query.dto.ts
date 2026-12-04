import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Trim } from '../../common/transformers/trim.transformer';

export const FAN_SEARCH_PAGE_DEFAULT = 20;
export const FAN_SEARCH_PAGE_MAX = 50;

// Búsqueda de perfiles de aficionados por nombre (parcial) o por correo (exacto)
export class SearchFansQueryDto {
  @Trim()
  @IsString({ message: 'La búsqueda debe ser texto' })
  @IsNotEmpty({ message: 'Indica un nombre para buscar' })
  @MaxLength(100, { message: 'La búsqueda no puede superar 100 caracteres' })
  q!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El límite debe ser un número entero' })
  @Min(1, { message: 'El límite debe ser al menos 1' })
  @Max(FAN_SEARCH_PAGE_MAX, { message: `El límite no puede superar ${FAN_SEARCH_PAGE_MAX}` })
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El desplazamiento debe ser un número entero' })
  @Min(0, { message: 'El desplazamiento no puede ser negativo' })
  offset?: number;
}
