import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import type { EpaycoTransactionData } from '../payments/epayco/epayco.client';
import { TicketPaymentsService } from './ticket-payments.service';

/**
 * URL de confirmación de ePayco (servidor a servidor). Es pública porque la llama ePayco, no un usuario:
 * la autenticidad se comprueba con la firma x_signature (P_CUST_ID_CLIENTE y P_KEY del comercio).
 * ePayco solo puede llamarla si el backend es accesible desde internet (por ejemplo con un túnel).
 */
@Controller('payments/epayco')
export class EpaycoConfirmationController {
  constructor(private readonly ticketPayments: TicketPaymentsService) {}

  @Public()
  @Post('confirmation')
  @HttpCode(200)
  confirmByPost(@Body() data: EpaycoTransactionData) {
    return this.ticketPayments.confirm(data);
  }

  // ePayco también puede enviar la confirmación como parámetros de la URL
  @Public()
  @Get('confirmation')
  confirmByGet(@Query() data: EpaycoTransactionData) {
    return this.ticketPayments.confirm(data);
  }
}
