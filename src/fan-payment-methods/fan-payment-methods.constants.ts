// Tipos de método de pago que un aficionado puede guardar.
// CASH y WALLET no se permiten aquí: el monedero es una fuente de pago aparte.
export enum FanPaymentMethodType {
  CARD = 'CARD',
  PSE = 'PSE',
  NEQUI = 'NEQUI',
}

// Tipo de cuenta usado por PSE
export enum FanPaymentAccountType {
  SAVINGS = 'SAVINGS',
  CHECKING = 'CHECKING',
}

// Tipos que acepta el módulo de métodos del aficionado
export const FAN_PAYMENT_METHOD_TYPES = [
  FanPaymentMethodType.CARD,
  FanPaymentMethodType.PSE,
  FanPaymentMethodType.NEQUI,
] as const;

// Longitudes y formatos validados en los DTO y en el servicio
export const CARD_HOLDER_MAX_LENGTH = 100;
export const NEQUI_PHONE_PATTERN = /^3\d{9}$/;
export const CARD_NUMBER_PATTERN = /^\d{13,19}$/;
export const PSE_ACCOUNT_PATTERN = /^\d{6,20}$/;
export const CVV_PATTERN = /^\d{3,4}$/;
export const ALIAS_MAX_LENGTH = 60;
