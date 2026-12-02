import { Transform, Type } from 'class-transformer';
import {
  IsDefined,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Trim, TrimToNull } from '../../common/transformers/trim.transformer';
import {
  ALIAS_MAX_LENGTH,
  CARD_HOLDER_MAX_LENGTH,
  CARD_NUMBER_PATTERN,
  CVV_PATTERN,
  FanPaymentAccountType,
  FanPaymentMethodType,
  NEQUI_PHONE_PATTERN,
  PSE_ACCOUNT_PATTERN,
} from '../fan-payment-methods.constants';

// Convierte un valor a string y quita todo lo que no sea dígito
const Digits = () =>
  Transform(({ value }) =>
    typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\D/g, '') : value,
  );

export class CardDetailsDto {
  @Digits()
  @IsString({ message: 'El número de la tarjeta debe ser texto' })
  @Matches(CARD_NUMBER_PATTERN, { message: 'El número de la tarjeta debe tener entre 13 y 19 dígitos' })
  number!: string;

  @Trim()
  @IsString({ message: 'El titular debe ser texto' })
  @IsNotEmpty({ message: 'El titular de la tarjeta es obligatorio' })
  @MaxLength(CARD_HOLDER_MAX_LENGTH, { message: 'El titular no puede superar 100 caracteres' })
  holderName!: string;

  @Type(() => Number)
  @IsInt({ message: 'El mes de vencimiento debe ser un número entero' })
  @Min(1, { message: 'El mes de vencimiento debe estar entre 1 y 12' })
  @Max(12, { message: 'El mes de vencimiento debe estar entre 1 y 12' })
  expiryMonth!: number;

  @Type(() => Number)
  @IsInt({ message: 'El año de vencimiento debe ser un número entero' })
  @Min(2000, { message: 'El año de vencimiento no es válido' })
  @Max(2100, { message: 'El año de vencimiento no es válido' })
  expiryYear!: number;

  @IsString({ message: 'El CVV debe ser texto' })
  @Matches(CVV_PATTERN, { message: 'El CVV debe tener 3 o 4 dígitos' })
  cvv!: string;
}

export class PseDetailsDto {
  @Trim()
  @IsString({ message: 'El banco debe ser texto' })
  @IsNotEmpty({ message: 'El banco es obligatorio' })
  @MaxLength(60, { message: 'El banco no puede superar 60 caracteres' })
  bankName!: string;

  @IsEnum(FanPaymentAccountType, { message: 'El tipo de cuenta debe ser SAVINGS o CHECKING' })
  accountType!: FanPaymentAccountType;

  @Digits()
  @IsString({ message: 'El número de cuenta debe ser texto' })
  @Matches(PSE_ACCOUNT_PATTERN, { message: 'El número de cuenta debe tener entre 6 y 20 dígitos' })
  accountNumber!: string;

  @Trim()
  @IsString({ message: 'El titular debe ser texto' })
  @IsNotEmpty({ message: 'El titular de la cuenta es obligatorio' })
  @MaxLength(CARD_HOLDER_MAX_LENGTH, { message: 'El titular no puede superar 100 caracteres' })
  holderName!: string;
}

export class NequiDetailsDto {
  @Digits()
  @IsString({ message: 'El celular debe ser texto' })
  @Matches(NEQUI_PHONE_PATTERN, { message: 'El celular de Nequi debe tener 10 dígitos y empezar por 3' })
  phone!: string;

  @Trim()
  @IsString({ message: 'El titular debe ser texto' })
  @IsNotEmpty({ message: 'El titular de Nequi es obligatorio' })
  @MaxLength(CARD_HOLDER_MAX_LENGTH, { message: 'El titular no puede superar 100 caracteres' })
  holderName!: string;
}

export class CreateFanPaymentMethodDto {
  @IsEnum(FanPaymentMethodType, { message: 'El tipo debe ser CARD, PSE o NEQUI' })
  type!: FanPaymentMethodType;

  @IsOptional()
  @TrimToNull()
  @IsString({ message: 'El alias debe ser texto' })
  @MaxLength(ALIAS_MAX_LENGTH, { message: 'El alias no puede superar 60 caracteres' })
  alias?: string | null;

  @ValidateIf((dto: CreateFanPaymentMethodDto) => dto.type === FanPaymentMethodType.CARD)
  @IsDefined({ message: 'Los datos de la tarjeta son obligatorios' })
  @ValidateNested()
  @Type(() => CardDetailsDto)
  card?: CardDetailsDto;

  @ValidateIf((dto: CreateFanPaymentMethodDto) => dto.type === FanPaymentMethodType.PSE)
  @IsDefined({ message: 'Los datos de PSE son obligatorios' })
  @ValidateNested()
  @Type(() => PseDetailsDto)
  pse?: PseDetailsDto;

  @ValidateIf((dto: CreateFanPaymentMethodDto) => dto.type === FanPaymentMethodType.NEQUI)
  @IsDefined({ message: 'Los datos de Nequi son obligatorios' })
  @ValidateNested()
  @Type(() => NequiDetailsDto)
  nequi?: NequiDetailsDto;
}

export class UpdateFanPaymentMethodDto {
  @IsOptional()
  @TrimToNull()
  @IsString({ message: 'El alias debe ser texto' })
  @MaxLength(ALIAS_MAX_LENGTH, { message: 'El alias no puede superar 60 caracteres' })
  alias?: string | null;
}
