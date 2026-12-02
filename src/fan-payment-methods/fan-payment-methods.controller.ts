import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { CurrentUserId } from '../common/decorators/current-user-id.decorator';
import { UpdateStatusDto } from '../common/dto/update-status.dto';
import { CreateFanPaymentMethodDto, UpdateFanPaymentMethodDto } from './dto/create-fan-payment-method.dto';
import { FanPaymentMethodsService } from './fan-payment-methods.service';

// Rutas "me" antes que las de administración con :fanId
@Controller()
export class FanPaymentMethodsController {
  constructor(private readonly fanPaymentMethodsService: FanPaymentMethodsService) {}

  @Post('fans/me/payment-methods')
  create(@CurrentUserId() userId: number, @Body() dto: CreateFanPaymentMethodDto) {
    return this.fanPaymentMethodsService.create(userId, dto);
  }

  @Get('fans/me/payment-methods')
  findMine(@CurrentUserId() userId: number) {
    return this.fanPaymentMethodsService.findMine(userId);
  }

  @Get('fans/me/payment-methods/:id')
  findOne(@CurrentUserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.fanPaymentMethodsService.findOneMine(userId, id);
  }

  @Patch('fans/me/payment-methods/:id/status')
  updateStatus(
    @CurrentUserId() userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStatusDto,
  ) {
    return this.fanPaymentMethodsService.updateStatus(userId, id, dto);
  }

  @Patch('fans/me/payment-methods/:id')
  update(
    @CurrentUserId() userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateFanPaymentMethodDto,
  ) {
    return this.fanPaymentMethodsService.update(userId, id, dto);
  }

  @Delete('fans/me/payment-methods/:id')
  remove(@CurrentUserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.fanPaymentMethodsService.remove(userId, id);
  }

  // Consulta del administrador: métodos vigentes de un aficionado
  @Get('fans/:fanId/payment-methods')
  findByFan(@Param('fanId', ParseIntPipe) fanId: number) {
    return this.fanPaymentMethodsService.findByFan(fanId);
  }
}
