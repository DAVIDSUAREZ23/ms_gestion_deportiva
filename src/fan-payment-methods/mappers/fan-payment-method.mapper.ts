import { Injectable } from '@nestjs/common';
import { Fan } from '../../fans/entities/fan.entity';
import { PaymentMethod } from '../../payments/entities/payment-method.entity';
import { CreateFanPaymentMethodDto } from '../dto/create-fan-payment-method.dto';
import {
  FanPaymentMethodResponseDto,
  FanPaymentMethodSummaryDto,
} from '../dto/fan-payment-method-response.dto';
import { FanPaymentAccountType, FanPaymentMethodType } from '../fan-payment-methods.constants';
import { FanPaymentMethod } from '../entities/fan-payment-method.entity';
import { describeCard, describeNequi, describePse } from '../utils/payment-method.utils';

// Datos ya normalizados y validados por el servicio antes de persistir
export type PreparedPaymentMethodDetails = {
  holderName: string;
  last4: string | null;
  maskedNumber: string | null;
  brand: string | null;
  expiryMonth: number | null;
  expiryYear: number | null;
  bankName: string | null;
  accountType: FanPaymentAccountType | null;
  phone: string | null;
  fingerprint: string;
};

@Injectable()
export class FanPaymentMethodMapper {
  toEntity(
    fan: Fan,
    paymentMethod: PaymentMethod,
    dto: CreateFanPaymentMethodDto,
    details: PreparedPaymentMethodDetails,
  ): FanPaymentMethod {
    return Object.assign(new FanPaymentMethod(), {
      fan,
      paymentMethod,
      alias: dto.alias ?? null,
      active: true,
      deletedAt: null,
      ...details,
    });
  }

  toResponseDto(method: FanPaymentMethod): FanPaymentMethodResponseDto {
    return {
      id: method.id,
      type: method.paymentMethod.code as FanPaymentMethodType,
      alias: method.alias,
      active: method.active,
      holderName: method.holderName,
      brand: method.brand,
      last4: method.last4,
      maskedNumber: method.maskedNumber,
      expiryMonth: method.expiryMonth,
      expiryYear: method.expiryYear,
      bankName: method.bankName,
      accountType: method.accountType,
      phone: method.phone,
      createdAt: (method.createdAt ?? new Date()).toISOString(),
    };
  }

  toResponseDtoList(methods: FanPaymentMethod[]): FanPaymentMethodResponseDto[] {
    return methods.map((method) => this.toResponseDto(method));
  }

  toSummaryDto(method: FanPaymentMethod): FanPaymentMethodSummaryDto {
    return {
      id: method.id,
      type: method.paymentMethod.code as FanPaymentMethodType,
      alias: method.alias,
      holderName: method.holderName,
      brand: method.brand,
      last4: method.last4,
      maskedNumber: method.maskedNumber,
      bankName: method.bankName,
      accountType: method.accountType,
      phone: method.phone,
    };
  }

  // Etiqueta legible que se congela en la apuesta para conservar el historial
  toLabel(method: FanPaymentMethod): string {
    switch (method.paymentMethod.code) {
      case FanPaymentMethodType.CARD:
        return describeCard(method.brand, method.last4);
      case FanPaymentMethodType.PSE:
        return describePse(method.bankName, method.accountType, method.last4);
      case FanPaymentMethodType.NEQUI:
        return describeNequi(method.phone);
      default:
        return method.paymentMethod.name;
    }
  }
}
