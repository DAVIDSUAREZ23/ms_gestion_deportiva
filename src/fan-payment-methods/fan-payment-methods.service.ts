import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, QueryFailedError, Repository } from 'typeorm';
import { UpdateStatusDto } from '../common/dto/update-status.dto';
import { FansService } from '../fans/fans.service';
import { PaymentMethodsService } from '../payments/services/payment-methods.service';
import { CreateFanPaymentMethodDto, UpdateFanPaymentMethodDto } from './dto/create-fan-payment-method.dto';
import { FanPaymentMethodResponseDto } from './dto/fan-payment-method-response.dto';
import { FanPaymentAccountType, FanPaymentMethodType } from './fan-payment-methods.constants';
import { FanPaymentMethod } from './entities/fan-payment-method.entity';
import { FanPaymentMethodMapper, PreparedPaymentMethodDetails } from './mappers/fan-payment-method.mapper';
import {
  cardFingerprint,
  detectCardBrand,
  isExpiryInFuture,
  isValidLuhn,
  maskAccountNumber,
  maskCardNumber,
  maskPhone,
  nequiFingerprint,
  normalizeBankName,
  normalizeDigits,
  pseFingerprint,
} from './utils/payment-method.utils';

// Métodos de pago propios de cada aficionado: tarjeta, PSE y Nequi.
// La baja es lógica para no romper el historial de apuestas.
@Injectable()
export class FanPaymentMethodsService {
  constructor(
    @InjectRepository(FanPaymentMethod) private readonly methodsRepository: Repository<FanPaymentMethod>,
    private readonly fansService: FansService,
    private readonly paymentMethodsService: PaymentMethodsService,
    private readonly methodMapper: FanPaymentMethodMapper,
  ) {}

  async create(userId: number, dto: CreateFanPaymentMethodDto): Promise<FanPaymentMethodResponseDto> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const paymentMethod = await this.paymentMethodsService.findActiveByCodeOrFail(dto.type);
    this.ensureOnlyTypeDetails(dto);
    const details = this.prepare(dto);

    if (await this.methodsRepository.existsBy({ fingerprint: details.fingerprint })) {
      throw new ConflictException('Ya existe un método de pago con estos datos');
    }

    const entity = this.methodMapper.toEntity(fan, paymentMethod, dto, details);
    try {
      return this.methodMapper.toResponseDto(await this.methodsRepository.save(entity));
    } catch (error) {
      if (this.isDuplicate(error)) {
        throw new ConflictException('Ya existe un método de pago con estos datos');
      }
      throw error;
    }
  }

  async findMine(userId: number): Promise<FanPaymentMethodResponseDto[]> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const methods = await this.findByFanId(fan.id);
    return this.methodMapper.toResponseDtoList(methods);
  }

  async findOneMine(userId: number, id: number): Promise<FanPaymentMethodResponseDto> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    return this.methodMapper.toResponseDto(await this.findOwnedOrFail(fan.id, id));
  }

  async update(userId: number, id: number, dto: UpdateFanPaymentMethodDto): Promise<FanPaymentMethodResponseDto> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const method = await this.findOwnedOrFail(fan.id, id);
    if (dto.alias !== undefined) {
      method.alias = dto.alias;
    }
    return this.methodMapper.toResponseDto(await this.methodsRepository.save(method));
  }

  async updateStatus(userId: number, id: number, dto: UpdateStatusDto): Promise<FanPaymentMethodResponseDto> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const method = await this.findOwnedOrFail(fan.id, id);
    method.active = dto.active;
    return this.methodMapper.toResponseDto(await this.methodsRepository.save(method));
  }

  // Baja lógica: libera la huella para que el aficionado pueda volver a agregar el método
  async remove(userId: number, id: number): Promise<{ message: string }> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const method = await this.findOwnedOrFail(fan.id, id);
    method.active = false;
    method.deletedAt = new Date();
    method.fingerprint = null;
    await this.methodsRepository.save(method);
    return { message: 'Método de pago eliminado correctamente' };
  }

  // Consulta administrativa de los métodos vigentes de un aficionado
  async findByFan(fanId: number): Promise<FanPaymentMethodResponseDto[]> {
    await this.fansService.findByIdOrFail(fanId);
    return this.methodMapper.toResponseDtoList(await this.findByFanId(fanId));
  }

  // Usado por las apuestas: el método debe pertenecer al aficionado y estar vigente
  async findActiveOwnedOrFail(fanId: number, id: number): Promise<FanPaymentMethod> {
    const method = await this.methodsRepository.findOne({
      where: { id, fan: { id: fanId }, deletedAt: IsNull() },
      relations: { paymentMethod: true },
    });
    if (!method) {
      throw new NotFoundException('No tienes un método de pago con ese id');
    }
    if (!method.active) {
      throw new BadRequestException('El método de pago está inactivo');
    }
    if (!method.paymentMethod.active) {
      throw new BadRequestException(`El método de pago "${method.paymentMethod.name}" está inactivo`);
    }
    return method;
  }

  private async findByFanId(fanId: number): Promise<FanPaymentMethod[]> {
    return this.methodsRepository.find({
      where: { fan: { id: fanId }, deletedAt: IsNull() },
      relations: { paymentMethod: true },
      order: { createdAt: 'DESC', id: 'DESC' },
    });
  }

  private async findOwnedOrFail(fanId: number, id: number): Promise<FanPaymentMethod> {
    const method = await this.methodsRepository.findOne({
      where: { id, fan: { id: fanId }, deletedAt: IsNull() },
      relations: { paymentMethod: true },
    });
    if (!method) {
      throw new NotFoundException('No tienes un método de pago con ese id');
    }
    return method;
  }

  // Evita que lleguen datos de una rama distinta a la elegida (card, pse o nequi)
  private ensureOnlyTypeDetails(dto: CreateFanPaymentMethodDto): void {
    const provided = [dto.card, dto.pse, dto.nequi].filter((details) => details !== undefined).length;
    if (provided !== 1) {
      throw new BadRequestException('Debes enviar los datos del tipo de método de pago seleccionado');
    }
    if (dto.type !== FanPaymentMethodType.CARD && dto.card !== undefined) {
      throw new BadRequestException('Los datos de tarjeta no corresponden al tipo seleccionado');
    }
    if (dto.type !== FanPaymentMethodType.PSE && dto.pse !== undefined) {
      throw new BadRequestException('Los datos de PSE no corresponden al tipo seleccionado');
    }
    if (dto.type !== FanPaymentMethodType.NEQUI && dto.nequi !== undefined) {
      throw new BadRequestException('Los datos de Nequi no corresponden al tipo seleccionado');
    }
  }

  private prepare(dto: CreateFanPaymentMethodDto): PreparedPaymentMethodDetails {
    switch (dto.type) {
      case FanPaymentMethodType.CARD:
        return this.prepareCard(dto);
      case FanPaymentMethodType.PSE:
        return this.preparePse(dto);
      case FanPaymentMethodType.NEQUI:
        return this.prepareNequi(dto);
      default:
        throw new BadRequestException('El tipo de método de pago no es válido');
    }
  }

  private prepareCard(dto: CreateFanPaymentMethodDto): PreparedPaymentMethodDetails {
    const card = dto.card!;
    const digits = normalizeDigits(card.number);
    if (!isValidLuhn(digits)) {
      throw new BadRequestException('El número de la tarjeta no es válido');
    }
    if (!isExpiryInFuture(card.expiryMonth, card.expiryYear)) {
      throw new BadRequestException('La tarjeta está vencida');
    }
    return {
      holderName: card.holderName,
      last4: digits.slice(-4),
      maskedNumber: maskCardNumber(digits),
      brand: detectCardBrand(digits),
      expiryMonth: card.expiryMonth,
      expiryYear: card.expiryYear,
      bankName: null,
      accountType: null,
      phone: null,
      fingerprint: cardFingerprint(digits),
    };
  }

  private preparePse(dto: CreateFanPaymentMethodDto): PreparedPaymentMethodDetails {
    const pse = dto.pse!;
    const accountNumber = normalizeDigits(pse.accountNumber);
    const bankName = normalizeBankName(pse.bankName);
    return {
      holderName: pse.holderName,
      last4: accountNumber.slice(-4),
      maskedNumber: maskAccountNumber(accountNumber),
      brand: null,
      expiryMonth: null,
      expiryYear: null,
      bankName,
      accountType: pse.accountType as FanPaymentAccountType,
      phone: null,
      fingerprint: pseFingerprint(bankName, pse.accountType, accountNumber),
    };
  }

  private prepareNequi(dto: CreateFanPaymentMethodDto): PreparedPaymentMethodDetails {
    const nequi = dto.nequi!;
    const phone = normalizeDigits(nequi.phone);
    return {
      holderName: nequi.holderName,
      last4: phone.slice(-4),
      maskedNumber: maskPhone(phone),
      brand: null,
      expiryMonth: null,
      expiryYear: null,
      bankName: null,
      accountType: null,
      phone: maskPhone(phone),
      fingerprint: nequiFingerprint(phone),
    };
  }

  private isDuplicate(error: unknown): boolean {
    const code = (error as QueryFailedError & { driverError?: { code?: string } })?.driverError?.code;
    return error instanceof QueryFailedError && code === 'ER_DUP_ENTRY';
  }
}
