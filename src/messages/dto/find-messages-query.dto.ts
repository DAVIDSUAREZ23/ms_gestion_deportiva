import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const MESSAGES_PAGE_DEFAULT = 30;
export const MESSAGES_PAGE_MAX = 100;

export class FindMessagesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El mensaje de referencia debe ser un id numérico' })
  @Min(1, { message: 'El mensaje de referencia debe ser un id válido' })
  before?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El límite debe ser un número entero' })
  @Min(1, { message: 'El límite debe ser al menos 1' })
  @Max(MESSAGES_PAGE_MAX, { message: `El límite no puede superar ${MESSAGES_PAGE_MAX}` })
  limit?: number;
}
