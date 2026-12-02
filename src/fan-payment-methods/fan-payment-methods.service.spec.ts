import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { asRepository, createRepositoryMock, RepositoryMock } from '../common/testing/repository.mock';
import { Fan } from '../fans/entities/fan.entity';
import { FansService } from '../fans/fans.service';
import { PaymentMethod } from '../payments/entities/payment-method.entity';
import { PaymentMethodsService } from '../payments/services/payment-methods.service';
import { CreateFanPaymentMethodDto } from './dto/create-fan-payment-method.dto';
import { FanPaymentMethod } from './entities/fan-payment-method.entity';
import { FanPaymentAccountType, FanPaymentMethodType } from './fan-payment-methods.constants';
import { FanPaymentMethodsService } from './fan-payment-methods.service';
import { FanPaymentMethodMapper } from './mappers/fan-payment-method.mapper';
import { cardFingerprint, maskCardNumber, nequiFingerprint } from './utils/payment-method.utils';

const FAN = Object.assign(new Fan(), {
  id: 4,
  userId: 7,
  displayName: 'Ana',
  email: 'ana@correo.com',
  active: true,
});

const CARD_METHOD = Object.assign(new PaymentMethod(), { id: 2, code: 'CARD', name: 'Tarjeta', active: true });
const PSE_METHOD = Object.assign(new PaymentMethod(), { id: 3, code: 'PSE', name: 'PSE', active: true });
const NEQUI_METHOD = Object.assign(new PaymentMethod(), { id: 4, code: 'NEQUI', name: 'Nequi', active: true });

const CARD_DTO: CreateFanPaymentMethodDto = {
  type: FanPaymentMethodType.CARD,
  alias: 'Visa principal',
  card: {
    number: '4242424242424242',
    holderName: 'Ana Perez',
    expiryMonth: 12,
    expiryYear: 2999,
    cvv: '123',
  },
};

const PSE_DTO: CreateFanPaymentMethodDto = {
  type: FanPaymentMethodType.PSE,
  pse: {
    bankName: 'Bancolombia',
    accountType: FanPaymentAccountType.SAVINGS,
    accountNumber: '1234567890',
    holderName: 'Ana Perez',
  },
};

const NEQUI_DTO: CreateFanPaymentMethodDto = {
  type: FanPaymentMethodType.NEQUI,
  nequi: {
    phone: '3001234567',
    holderName: 'Ana Perez',
  },
};

describe('FanPaymentMethodsService (Métodos de pago del aficionado)', () => {
  let methodsRepository: RepositoryMock<FanPaymentMethod>;
  let fansService: { findActiveByUserOrFail: jest.Mock; findByIdOrFail: jest.Mock };
  let paymentMethodsService: { findActiveByCodeOrFail: jest.Mock };
  let service: FanPaymentMethodsService;

  beforeEach(() => {
    methodsRepository = createRepositoryMock<FanPaymentMethod>();
    fansService = {
      findActiveByUserOrFail: jest.fn().mockResolvedValue(FAN),
      findByIdOrFail: jest.fn().mockResolvedValue(FAN),
    };
    paymentMethodsService = {
      findActiveByCodeOrFail: jest.fn((code: string) => {
        if (code === 'CARD') return Promise.resolve(CARD_METHOD);
        if (code === 'PSE') return Promise.resolve(PSE_METHOD);
        return Promise.resolve(NEQUI_METHOD);
      }),
    };

    service = new FanPaymentMethodsService(
      asRepository(methodsRepository),
      fansService as unknown as FansService,
      paymentMethodsService as unknown as PaymentMethodsService,
      new FanPaymentMethodMapper(),
    );
  });

  it('crea una tarjeta guardando solo máscara, marca y huella', async () => {
    const result = await service.create(7, CARD_DTO);

    expect(methodsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        last4: '4242',
        maskedNumber: '**** **** **** 4242',
        brand: 'VISA',
        fingerprint: cardFingerprint('4242424242424242'),
        active: true,
        deletedAt: null,
      }),
    );
    expect(result.type).toBe(FanPaymentMethodType.CARD);
    expect(result.maskedNumber).toBe(maskCardNumber('4242424242424242'));
    expect(result).not.toHaveProperty('number');
    expect(result).not.toHaveProperty('cvv');
  });

  it('rechaza una tarjeta con dígito verificador inválido', async () => {
    await expect(
      service.create(7, { ...CARD_DTO, card: { ...CARD_DTO.card!, number: '4242424242424241' } }),
    ).rejects.toThrow(BadRequestException);
    expect(methodsRepository.save).not.toHaveBeenCalled();
  });

  it('rechaza una tarjeta vencida', async () => {
    await expect(
      service.create(7, { ...CARD_DTO, card: { ...CARD_DTO.card!, expiryYear: 2000 } }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rechaza datos de una rama distinta al tipo elegido', async () => {
    await expect(service.create(7, { ...CARD_DTO, pse: PSE_DTO.pse })).rejects.toThrow(BadRequestException);
  });

  it('rechaza un método con los mismos datos aunque sea de otro aficionado', async () => {
    methodsRepository.existsBy.mockResolvedValue(true);

    await expect(service.create(7, CARD_DTO)).rejects.toThrow(ConflictException);
    expect(methodsRepository.save).not.toHaveBeenCalled();
  });

  it('crea un PSE normalizando el banco y enmascarando la cuenta', async () => {
    const result = await service.create(7, PSE_DTO);

    expect(result.bankName).toBe('BANCOLOMBIA');
    expect(result.accountType).toBe(FanPaymentAccountType.SAVINGS);
    expect(result.maskedNumber).toBe('**** **** 7890');
  });

  it('crea un Nequi con el celular enmascarado y su huella', async () => {
    const result = await service.create(7, NEQUI_DTO);

    expect(result.phone).toBe('300***4567');
    expect(result.maskedNumber).toBe('300***4567');
    expect(methodsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ fingerprint: nequiFingerprint('3001234567') }),
    );
  });

  it('lista solo los métodos vigentes del aficionado', async () => {
    methodsRepository.find.mockResolvedValue([Object.assign(new FanPaymentMethod(), {
      id: 1,
      fan: FAN,
      paymentMethod: CARD_METHOD,
      alias: null,
      holderName: 'Ana Perez',
      active: true,
      deletedAt: null,
    })]);

    const result = await service.findMine(7);

    expect(result).toHaveLength(1);
    expect(methodsRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ fan: { id: FAN.id } }) }),
    );
  });

  it('no permite consultar un método de otro aficionado', async () => {
    methodsRepository.findOne.mockResolvedValue(null);

    await expect(service.findOneMine(7, 99)).rejects.toThrow(NotFoundException);
  });

  it('la baja es lógica y libera la huella para volver a registrar el método', async () => {
    const method = Object.assign(new FanPaymentMethod(), {
      id: 1,
      fan: FAN,
      paymentMethod: CARD_METHOD,
      holderName: 'Ana Perez',
      fingerprint: cardFingerprint('4242424242424242'),
      active: true,
      deletedAt: null,
    });
    methodsRepository.findOne.mockResolvedValue(method);

    const result = await service.remove(7, 1);

    expect(result.message).toContain('eliminado');
    expect(method.active).toBe(false);
    expect(method.deletedAt).not.toBeNull();
    expect(method.fingerprint).toBeNull();
    expect(methodsRepository.remove).not.toHaveBeenCalled();
  });

  it('permite desactivar y reactivar sin borrar el registro', async () => {
    const method = Object.assign(new FanPaymentMethod(), {
      id: 1,
      fan: FAN,
      paymentMethod: CARD_METHOD,
      holderName: 'Ana Perez',
      active: true,
      deletedAt: null,
    });
    methodsRepository.findOne.mockResolvedValue(method);

    await expect(service.updateStatus(7, 1, { active: false })).resolves.toMatchObject({ active: false });
    expect(methodsRepository.remove).not.toHaveBeenCalled();
  });

  it('el administrador consulta los métodos vigentes de un aficionado', async () => {
    methodsRepository.find.mockResolvedValue([]);

    await expect(service.findByFan(FAN.id)).resolves.toEqual([]);
    expect(fansService.findByIdOrFail).toHaveBeenCalledWith(FAN.id);
  });
});
