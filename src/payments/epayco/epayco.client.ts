import { createHash } from 'node:crypto';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

// Consulta pública de ePayco para validar una transacción a partir de su referencia (ref_payco)
const VALIDATION_URL = 'https://secure.epayco.co/validation/v1/reference';
const REQUEST_TIMEOUT_MS = 15000;

// Códigos de x_cod_response de ePayco
export enum EpaycoResponseCode {
  ACCEPTED = 1,
  REJECTED = 2,
  PENDING = 3,
  FAILED = 4,
}

/** Datos de una transacción tal como los envía ePayco (confirmación) o los devuelve su validación. */
export type EpaycoTransactionData = {
  x_ref_payco: string;
  x_transaction_id: string;
  x_id_invoice: string;
  x_amount: string;
  x_currency_code: string;
  x_signature: string;
  x_cod_response: string | number;
  x_response?: string;
  x_response_reason_text?: string;
  x_franchise?: string;
  x_approval_code?: string;
  x_customer_email?: string;
  x_test_request?: string;
};

/** Parámetros con los que el frontend abre el checkout de ePayco (pasarela en modo pruebas). */
export type EpaycoCheckout = {
  key: string;
  test: boolean;
  name: string;
  description: string;
  invoice: string;
  currency: 'cop';
  amount: string;
  tax_base: string;
  tax: string;
  country: 'co';
  lang: 'es';
  external: 'false';
  response: string;
  confirmation?: string;
  email_billing: string;
  name_billing: string;
  extra1: string;
};

/**
 * Integración con ePayco. El cobro lo hace ePayco en su checkout (tarjetas de prueba en modo test) y envía el
 * correo de confirmación al comprador; aquí se arma el checkout con el valor a pagar y se verifica que la
 * confirmación sea auténtica (firma SHA-256 con P_CUST_ID_CLIENTE y P_KEY del comercio).
 */
@Injectable()
export class EpaycoClient {
  private readonly logger = new Logger(EpaycoClient.name);

  constructor(private readonly config: ConfigService) {}

  // Falla antes de reservar nada si faltan las llaves del comercio
  ensureConfigured(): void {
    for (const name of ['EPAYCO_PUBLIC_KEY', 'EPAYCO_P_CUST_ID_CLIENTE', 'EPAYCO_P_KEY', 'EPAYCO_RESPONSE_URL']) {
      this.required(name);
    }
  }

  checkout(input: { invoice: string; amount: number; description: string; customerEmail: string; customerName: string; reference: string }): EpaycoCheckout {
    const confirmation = this.config.get<string>('EPAYCO_CONFIRMATION_URL');
    return {
      key: this.required('EPAYCO_PUBLIC_KEY'),
      test: this.config.get<string>('EPAYCO_TEST', 'true') !== 'false',
      name: 'Boleto Aegis Sport',
      description: input.description,
      invoice: input.invoice,
      currency: 'cop',
      amount: input.amount.toFixed(2),
      tax_base: '0',
      tax: '0',
      country: 'co',
      lang: 'es',
      external: 'false',
      response: this.required('EPAYCO_RESPONSE_URL'),
      ...(confirmation && { confirmation }),
      email_billing: input.customerEmail,
      name_billing: input.customerName,
      extra1: input.reference,
    };
  }

  // Pregunta a ePayco por la transacción (la usa la página de respuesta: funciona aunque el backend no sea público)
  async findByReference(refPayco: string): Promise<EpaycoTransactionData | null> {
    try {
      const { data } = await axios.get<{ success: boolean; data?: EpaycoTransactionData }>(
        `${VALIDATION_URL}/${encodeURIComponent(refPayco)}`,
        { timeout: REQUEST_TIMEOUT_MS },
      );
      return data.success && data.data ? data.data : null;
    } catch (error) {
      this.logger.error(`No se pudo consultar ePayco (${refPayco}): ${(error as Error).message}`);
      throw new ServiceUnavailableException('No se pudo consultar la transacción en ePayco');
    }
  }

  // Firma que calcula ePayco: sha256(p_cust_id_cliente^p_key^x_ref_payco^x_transaction_id^x_amount^x_currency_code)
  isAuthentic(data: EpaycoTransactionData): boolean {
    const expected = createHash('sha256')
      .update(
        [this.required('EPAYCO_P_CUST_ID_CLIENTE'), this.required('EPAYCO_P_KEY'), data.x_ref_payco, data.x_transaction_id, data.x_amount, data.x_currency_code].join('^'),
      )
      .digest('hex');
    return expected === String(data.x_signature).toLowerCase();
  }

  private required(name: string): string {
    const value = this.config.get<string>(name);
    if (!value) {
      this.logger.error(`Falta la variable ${name} de ePayco`);
      throw new ServiceUnavailableException('ePayco no está configurado en el servidor');
    }
    return value;
  }
}
