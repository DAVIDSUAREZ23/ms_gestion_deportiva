import { createHash } from 'node:crypto';
import { FanPaymentAccountType, FanPaymentMethodType } from '../fan-payment-methods.constants';

// Quita espacios, guiones y cualquier carácter que no sea dígito
export function normalizeDigits(value: string): string {
  return value.replace(/\D/g, '');
}

// Algoritmo de Luhn: valida el dígito verificador de una tarjeta
export function isValidLuhn(cardNumber: string): boolean {
  const digits = normalizeDigits(cardNumber);
  if (digits.length < 13 || digits.length > 19) {
    return false;
  }

  let sum = 0;
  let doubleDigit = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index]);
    if (doubleDigit) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    doubleDigit = !doubleDigit;
  }
  return sum % 10 === 0;
}

// Marca de la tarjeta a partir de su prefijo (BIN aproximado)
export function detectCardBrand(cardNumber: string): string {
  const digits = normalizeDigits(cardNumber);
  if (digits.startsWith('4')) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'MASTERCARD';
  if (/^3[47]/.test(digits)) return 'AMEX';
  if (/^6(?:011|5)/.test(digits)) return 'DISCOVER';
  return 'OTRA';
}

// Deja visibles solo los últimos 4 dígitos
export function lastFourDigits(value: string): string {
  const digits = normalizeDigits(value);
  return digits.slice(-4).padStart(4, '*');
}

// Máscara de tarjeta: **** **** **** 4242
export function maskCardNumber(cardNumber: string): string {
  return `**** **** **** ${lastFourDigits(cardNumber)}`;
}

// Máscara de cuenta: **** **** 7890
export function maskAccountNumber(accountNumber: string): string {
  return `**** **** ${lastFourDigits(accountNumber)}`;
}

// Máscara de celular Nequi: 300***4567
export function maskPhone(phone: string): string {
  const digits = normalizeDigits(phone);
  if (digits.length < 7) return '***';
  return `${digits.slice(0, 3)}***${digits.slice(-4)}`;
}

// Normaliza el nombre del banco para comparar y guardar
export function normalizeBankName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

// Huella irreversible para detectar los mismos datos entre aficionados.
// Nunca se guarda el número completo de la tarjeta o de la cuenta.
export function buildFingerprint(type: FanPaymentMethodType, canonicalData: string): string {
  return createHash('sha256').update(`${type}|${canonicalData}`).digest('hex');
}

export function cardFingerprint(cardNumber: string): string {
  return buildFingerprint(FanPaymentMethodType.CARD, normalizeDigits(cardNumber));
}

export function pseFingerprint(bankName: string, accountType: FanPaymentAccountType, accountNumber: string): string {
  return buildFingerprint(
    FanPaymentMethodType.PSE,
    `${normalizeBankName(bankName)}|${accountType}|${normalizeDigits(accountNumber)}`,
  );
}

export function nequiFingerprint(phone: string): string {
  return buildFingerprint(FanPaymentMethodType.NEQUI, normalizeDigits(phone));
}

// El vencimiento debe ser el mes actual o posterior
export function isExpiryInFuture(month: number, year: number, now = new Date()): boolean {
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  return year > currentYear || (year === currentYear && month >= currentMonth);
}

// Etiqueta legible para el historial de apuestas
export function describeCard(brand: string | null, last4: string | null): string {
  if (brand && last4) return `${brand} **** ${last4}`;
  if (last4) return `Tarjeta **** ${last4}`;
  return 'Tarjeta';
}

export function describePse(bankName: string | null, accountType: FanPaymentAccountType | null, last4: string | null): string {
  const type = accountType === FanPaymentAccountType.CHECKING ? 'Corriente' : 'Ahorros';
  if (bankName && last4) return `${bankName} ${type} ****${last4}`;
  if (bankName) return `${bankName} ${type}`;
  return 'PSE';
}

export function describeNequi(phone: string | null): string {
  return phone ? `Nequi ${phone}` : 'Nequi';
}
