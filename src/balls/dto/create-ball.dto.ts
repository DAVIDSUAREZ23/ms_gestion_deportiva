import { IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';
import { Trim, TrimToNull } from '../../common/transformers/trim.transformer';

export class CreateBallDto {
  @Trim()
  @IsString({ message: 'El código debe ser texto' })
  @IsNotEmpty({ message: 'El código de la pelota es obligatorio' })
  @MaxLength(30, { message: 'El código no puede superar 30 caracteres' })
  code!: string;

  @TrimToNull()
  @IsOptional()
  @IsString({ message: 'La marca debe ser texto' })
  @MaxLength(60, { message: 'La marca no puede superar 60 caracteres' })
  brand?: string | null;

  @TrimToNull()
  @IsOptional()
  @IsString({ message: 'El modelo debe ser texto' })
  @MaxLength(60, { message: 'El modelo no puede superar 60 caracteres' })
  model?: string | null;

  @IsInt({ message: 'El deporte es obligatorio' })
  @IsPositive({ message: 'El deporte es obligatorio' })
  sportId!: number;
}
