import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

// Referencia con la que ePayco devuelve al comprador a la página de respuesta (?ref_payco=...)
export class VerifyEpaycoDto {
  @IsString({ message: 'La referencia de ePayco debe ser texto' })
  @IsNotEmpty({ message: 'Falta la referencia de ePayco (ref_payco)' })
  @MaxLength(60, { message: 'La referencia de ePayco no es válida' })
  refPayco!: string;
}
