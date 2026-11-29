import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';
import { Trim } from '../../common/transformers/trim.transformer';

export const MESSAGE_MAX_LENGTH = 2000;

export class SendMessageDto {
  @IsInt({ message: 'El destinatario debe ser un id numérico' })
  @Min(1, { message: 'El destinatario debe ser un id válido' })
  recipientFanId!: number;

  @Trim()
  @IsString({ message: 'El mensaje debe ser texto' })
  @IsNotEmpty({ message: 'El mensaje no puede estar vacío' })
  @MaxLength(MESSAGE_MAX_LENGTH, { message: `El mensaje no puede superar ${MESSAGE_MAX_LENGTH} caracteres` })
  content!: string;
}
