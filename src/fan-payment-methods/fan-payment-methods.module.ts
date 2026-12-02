import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FansModule } from '../fans/fans.module';
import { PaymentsModule } from '../payments/payments.module';
import { FanPaymentMethod } from './entities/fan-payment-method.entity';
import { FanPaymentMethodsController } from './fan-payment-methods.controller';
import { FanPaymentMethodsService } from './fan-payment-methods.service';
import { FanPaymentMethodMapper } from './mappers/fan-payment-method.mapper';

@Module({
  imports: [TypeOrmModule.forFeature([FanPaymentMethod]), FansModule, PaymentsModule],
  controllers: [FanPaymentMethodsController],
  providers: [FanPaymentMethodsService, FanPaymentMethodMapper],
  exports: [FanPaymentMethodsService, FanPaymentMethodMapper],
})
export class FanPaymentMethodsModule {}
