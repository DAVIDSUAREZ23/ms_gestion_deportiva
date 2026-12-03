import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { fullNameOf } from '../persons/entities/person.entity';
import { EpaycoClient, EpaycoResponseCode, EpaycoTransactionData } from '../payments/epayco/epayco.client';
import { PaymentGatewaysService } from '../payments/services/payment-gateways.service';
import { CheckoutResponseDto, TicketResponseDto } from './dto/ticket-response.dto';
import { BuyTicketDto } from './dto/buy-ticket.dto';
import { EpaycoConfirmationSource, EpaycoTransaction } from './entities/epayco-transaction.entity';
import { Ticket, TicketStatus } from './entities/ticket.entity';
import { TicketMapper } from './mappers/ticket.mapper';
import { TICKET_RELATIONS, TicketsService } from './tickets.service';

export const EPAYCO_GATEWAY_CODE = 'EPAYCO';

/**
 * Venta de entradas con ePayco (HU-GE-04):
 * 1. Se reserva el cupo y se arma el checkout con el valor exacto que debe pagar el aficionado.
 * 2. El aficionado paga en ePayco (modo pruebas, con las tarjetas de prueba de ePayco) y ePayco le envía el correo.
 * 3. ePayco confirma: por el endpoint de confirmación o al volver a la página de respuesta (se consulta a ePayco).
 *    La confirmación se valida (firma, factura y valor) y queda registrada en epayco_transactions.
 */
@Injectable()
export class TicketPaymentsService {
  private readonly logger = new Logger(TicketPaymentsService.name);

  constructor(
    @InjectRepository(Ticket) private readonly ticketsRepository: Repository<Ticket>,
    @InjectRepository(EpaycoTransaction) private readonly transactionsRepository: Repository<EpaycoTransaction>,
    private readonly ticketsService: TicketsService,
    private readonly paymentGatewaysService: PaymentGatewaysService,
    private readonly epayco: EpaycoClient,
    private readonly ticketMapper: TicketMapper,
  ) {}

  async checkout(userId: number, dto: BuyTicketDto): Promise<CheckoutResponseDto> {
    this.epayco.ensureConfigured();
    const gateway = await this.paymentGatewaysService.findActiveByCodeOrFail(EPAYCO_GATEWAY_CODE);
    const ticket = await this.ticketsService.reserve(userId, dto, gateway);
    const { person } = ticket.fan;
    const checkout = this.epayco.checkout({
      invoice: ticket.code,
      amount: ticket.price,
      description: `${ticket.match.homeTeam.name} vs ${ticket.match.awayTeam.name} · ${ticket.section.name}`,
      customerEmail: person.email ?? '',
      customerName: fullNameOf(person),
      reference: String(ticket.id),
    });
    return { ticket: this.ticketMapper.toResponseDto(ticket), checkout };
  }

  // Página de respuesta: el backend le pregunta a ePayco por la transacción (no se confía en lo que diga el navegador)
  async verifyFromResponse(userId: number, refPayco: string): Promise<TicketResponseDto> {
    const data = await this.epayco.findByReference(refPayco);
    if (!data) {
      throw new NotFoundException('ePayco no tiene una transacción con esa referencia');
    }
    const ticket = await this.apply(data, EpaycoConfirmationSource.RESPONSE);
    if (ticket.fan.person.userId !== userId) {
      throw new NotFoundException('No tienes un boleto con esa transacción');
    }
    return this.ticketMapper.toResponseDto(ticket);
  }

  // Endpoint de confirmación: ePayco lo llama directamente cuando el backend es accesible desde internet
  async confirm(data: EpaycoTransactionData): Promise<{ message: string }> {
    const ticket = await this.apply(data, EpaycoConfirmationSource.CONFIRMATION);
    return { message: `Boleto ${ticket.code}: ${ticket.status}` };
  }

  // Valida la transacción y deja el boleto pagado o rechazado; si ya se registró, no hace nada (idempotente)
  private async apply(data: EpaycoTransactionData, source: EpaycoConfirmationSource): Promise<Ticket> {
    if (!this.epayco.isAuthentic(data)) {
      this.logger.warn(`Firma de ePayco inválida para ${data.x_ref_payco}`);
      throw new BadRequestException('La firma de ePayco no es válida');
    }
    const ticket = await this.ticketsRepository.findOne({
      where: { code: data.x_id_invoice },
      relations: { ...TICKET_RELATIONS, fan: true },
    });
    if (!ticket) {
      throw new NotFoundException(`No existe el boleto ${data.x_id_invoice}`);
    }
    if (Number(data.x_amount) !== ticket.price) {
      throw new BadRequestException('El valor pagado en ePayco no coincide con el precio del boleto');
    }
    if (await this.transactionsRepository.existsBy({ refPayco: data.x_ref_payco })) {
      return ticket;
    }

    const code = Number(data.x_cod_response);
    await this.transactionsRepository.save(
      Object.assign(new EpaycoTransaction(), {
        ticket,
        refPayco: data.x_ref_payco,
        transactionId: data.x_transaction_id,
        invoice: data.x_id_invoice,
        amount: Number(data.x_amount),
        currency: data.x_currency_code,
        responseCode: code,
        responseText: data.x_response ?? data.x_response_reason_text ?? null,
        franchise: data.x_franchise ?? null,
        approvalCode: data.x_approval_code ?? null,
        testMode: String(data.x_test_request ?? 'TRUE').toUpperCase() !== 'FALSE',
        source,
      }),
    );
    this.updateTicket(ticket, code, data);
    this.logger.log(`ePayco ${source}: boleto ${ticket.code} → ${ticket.status} (ref ${data.x_ref_payco})`);
    return this.ticketsRepository.save(ticket);
  }

  private updateTicket(ticket: Ticket, code: number, data: EpaycoTransactionData): void {
    if (ticket.status !== TicketStatus.PENDING_PAYMENT && ticket.status !== TicketStatus.PAYMENT_FAILED) return;
    if (code === EpaycoResponseCode.ACCEPTED) {
      ticket.status = TicketStatus.ACTIVE;
      ticket.paidAt = new Date();
      ticket.paymentReference = data.x_ref_payco;
      ticket.paymentMethodLabel = data.x_franchise ? `ePayco · ${data.x_franchise}` : 'ePayco';
      ticket.reservationExpiresAt = null;
    } else if (code === EpaycoResponseCode.REJECTED || code === EpaycoResponseCode.FAILED) {
      ticket.status = TicketStatus.PAYMENT_FAILED;
      ticket.reservationExpiresAt = null;
    }
    // Pendiente: el cupo sigue reservado hasta que ePayco confirme
  }
}
