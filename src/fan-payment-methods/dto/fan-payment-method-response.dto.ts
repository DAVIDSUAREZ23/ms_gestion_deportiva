import { FanPaymentAccountType, FanPaymentMethodType } from '../fan-payment-methods.constants';

// Método guardado tal como se devuelve al aficionado o al administrador.
// Solo incluye datos enmascarados; nunca el número completo ni el CVV.
export class FanPaymentMethodResponseDto {
  id!: number;
  type!: FanPaymentMethodType;
  alias!: string | null;
  active!: boolean;
  holderName!: string;
  brand!: string | null;
  last4!: string | null;
  maskedNumber!: string | null;
  expiryMonth!: number | null;
  expiryYear!: number | null;
  bankName!: string | null;
  accountType!: FanPaymentAccountType | null;
  phone!: string | null;
  createdAt!: string;
}

// Resumen usado dentro de una apuesta para conservar el método utilizado
export class FanPaymentMethodSummaryDto {
  id!: number;
  type!: FanPaymentMethodType;
  alias!: string | null;
  holderName!: string;
  brand!: string | null;
  last4!: string | null;
  maskedNumber!: string | null;
  bankName!: string | null;
  accountType!: FanPaymentAccountType | null;
  phone!: string | null;
}
