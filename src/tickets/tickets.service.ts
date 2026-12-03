import { randomBytes } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, MoreThan, Repository } from 'typeorm';
import { FanPaymentMethodsService } from '../fan-payment-methods/fan-payment-methods.service';
import { FanPaymentMethodMapper } from '../fan-payment-methods/mappers/fan-payment-method.mapper';
import { FansService } from '../fans/fans.service';
import { Match, MatchStatus } from '../matches/entities/match.entity';
import { MATCH_RELATIONS, MatchesService } from '../matches/matches.service';
import { PAYMENT_GATEWAY } from '../payments/gateways/payment-gateway.port';
import type { PaymentChargeResult, PaymentGatewayPort } from '../payments/gateways/payment-gateway.port';
import { PaymentGatewaysService } from '../payments/services/payment-gateways.service';
import { VenueSection } from '../venue-sections/entities/venue-section.entity';
import { VenueSectionMapper } from '../venue-sections/mappers/venue-section.mapper';
import { VenueSectionsService } from '../venue-sections/venue-sections.service';
import { BuyTicketDto } from './dto/buy-ticket.dto';
import { UpdateTicketSalesDto } from './dto/update-ticket-sales.dto';
import { SectionAvailabilityDto, TicketMatchDto, TicketResponseDto } from './dto/ticket-response.dto';
import { SEAT_HOLDING_STATUSES, Ticket, TicketStatus } from './entities/ticket.entity';
import { TicketMapper } from './mappers/ticket.mapper';
import { TicketsRepository } from './repositories/tickets.repository';

const TICKET_RELATIONS = {
  match: MATCH_RELATIONS,
  section: true,
} as const;

// Boleto (HU-GE-04): compra con pago electrónico, cancelación del aficionado, disponibilidad por localidad
// y consulta del administrador
@Injectable()
export class TicketsService {
  constructor(
    @InjectRepository(Ticket) private readonly ticketsRepository: Repository<Ticket>,
    @InjectRepository(Match) private readonly matchesRepository: Repository<Match>,
    @InjectRepository(VenueSection) private readonly sectionsRepository: Repository<VenueSection>,
    private readonly fansService: FansService,
    private readonly matchesService: MatchesService,
    private readonly sectionsService: VenueSectionsService,
    private readonly sectionMapper: VenueSectionMapper,
    private readonly ticketMapper: TicketMapper,
    private readonly customTicketsRepository: TicketsRepository,
    private readonly fanPaymentMethodsService: FanPaymentMethodsService,
    private readonly fanPaymentMethodMapper: FanPaymentMethodMapper,
    private readonly paymentGatewaysService: PaymentGatewaysService,
    @Inject(PAYMENT_GATEWAY) private readonly paymentGateway: PaymentGatewayPort,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  // Partidos con boletería abierta: venta habilitada, programados, futuros, con escenario y de un torneo activo
  async findUpcomingMatches(): Promise<TicketMatchDto[]> {
    const matches = await this.matchesRepository.find({
      where: {
        status: MatchStatus.SCHEDULED,
        ticketSalesEnabled: true,
        scheduledAt: MoreThan(new Date()),
        phase: { tournament: { active: true } },
      },
      relations: MATCH_RELATIONS,
      order: { scheduledAt: 'ASC' },
    });
    return matches.filter((match) => match.venue !== null).map((match) => this.ticketMapper.toMatchDto(match));
  }

  // Cupos vendidos y disponibles de cada localidad activa del escenario del partido
  async getAvailability(matchId: number): Promise<SectionAvailabilityDto[]> {
    const match = await this.matchesService.findOrFail(matchId);
    if (!match.venue) return [];
    const sections = await this.sectionsRepository.find({
      where: { venue: { id: match.venue.id }, active: true },
      order: { price: 'DESC' },
    });
    const sold = await this.customTicketsRepository.countActiveByMatchAndSection(matchId);
    return sections.map((section) => {
      const soldInSection = sold.get(section.id) ?? 0;
      return {
        section: this.sectionMapper.toSummaryDto(section),
        capacity: section.capacity,
        sold: soldInSection,
        available: Math.max(section.capacity - soldInSection, 0),
      };
    });
  }

  // Compra con pago electrónico: se reserva el cupo, se cobra con la pasarela y el boleto queda activo o rechazado
  async buy(userId: number, dto: BuyTicketDto): Promise<TicketResponseDto> {
    const fan = await this.fansService.findActiveByUserOrFail(userId);
    const match = await this.matchesService.findOrFail(dto.matchId);
    this.ensureOnSale(match);
    const section = await this.sectionsService.findOrFail(dto.sectionId);
    this.ensureSectionOfMatchVenue(match, section);
    const paymentMethod = await this.fanPaymentMethodsService.findActiveOwnedOrFail(fan.id, dto.fanPaymentMethodId);
    const gateway = await this.paymentGatewaysService.findDefaultOrFail();

    const ticket = Object.assign(new Ticket(), {
      code: this.generateCode(),
      match,
      fan,
      section,
      price: section.price,
      status: TicketStatus.PENDING_PAYMENT,
      fanPaymentMethod: paymentMethod,
      paymentGateway: gateway,
      paymentMethodLabel: this.fanPaymentMethodMapper.toLabel(paymentMethod),
      paymentReference: null,
      paidAt: null,
      cancelledAt: null,
    });
    const reserved = await this.reserveSeat(ticket);
    const paid = await this.charge(reserved, paymentMethod.paymentMethod.code, gateway.code);
    return this.ticketMapper.toResponseDto(paid);
  }

  // Abre o cierra la venta de boletos de un partido (administrador)
  async setTicketSales(matchId: number, dto: UpdateTicketSalesDto): Promise<TicketMatchDto> {
    const match = await this.matchesService.findOrFail(matchId);
    if (dto.enabled && !this.isOnSale(match)) {
      throw new BadRequestException('Solo se puede abrir la venta de un partido programado que aún no ha empezado');
    }
    match.ticketSalesEnabled = dto.enabled;
    await this.matchesRepository.update(match.id, { ticketSalesEnabled: dto.enabled });
    return this.ticketMapper.toMatchDto(match);
  }

  async findMine(userId: number): Promise<TicketResponseDto[]> {
    const tickets = await this.ticketsRepository.find({
      where: { fan: { userId } },
      relations: TICKET_RELATIONS,
      order: { purchasedAt: 'DESC', id: 'DESC' },
    });
    return tickets.map((ticket) => this.ticketMapper.toResponseDto(ticket));
  }

  // El aficionado cancela su boleto antes de que empiece el partido; queda como historial
  async cancelMine(userId: number, ticketId: number): Promise<TicketResponseDto> {
    const ticket = await this.ticketsRepository.findOne({ where: { id: ticketId, fan: { userId } }, relations: TICKET_RELATIONS });
    if (!ticket) {
      throw new NotFoundException('No tienes un boleto con ese id');
    }
    if (ticket.status !== TicketStatus.ACTIVE) {
      throw new BadRequestException('El boleto ya está cancelado');
    }
    if (!this.isOnSale(ticket.match)) {
      throw new BadRequestException('El partido ya empezó o no está programado: el boleto no se puede cancelar');
    }
    ticket.status = TicketStatus.CANCELLED;
    ticket.cancelledAt = new Date();
    return this.ticketMapper.toResponseDto(await this.ticketsRepository.save(ticket));
  }

  async findByMatch(matchId: number): Promise<TicketResponseDto[]> {
    await this.matchesService.findOrFail(matchId);
    const tickets = await this.ticketsRepository.find({
      where: { match: { id: matchId } },
      relations: { ...TICKET_RELATIONS, fan: true },
      order: { purchasedAt: 'DESC' },
    });
    return tickets.map((ticket) => this.ticketMapper.toResponseDto(ticket, true));
  }

  private isOnSale(match: Match): boolean {
    return match.status === MatchStatus.SCHEDULED && new Date(match.scheduledAt) > new Date();
  }

  private ensureOnSale(match: Match): void {
    if (!this.isOnSale(match)) {
      throw new BadRequestException('La boletería de este partido está cerrada: ya empezó, terminó o fue cancelado');
    }
    if (!match.ticketSalesEnabled) {
      throw new BadRequestException('La venta de boletos para este partido no está habilitada');
    }
    if (!match.venue) {
      throw new BadRequestException('El partido aún no tiene escenario asignado');
    }
  }

  private ensureSectionOfMatchVenue(match: Match, section: VenueSection): void {
    if (section.venue.id !== match.venue?.id) {
      throw new BadRequestException(`"${section.name}" no es una localidad de ${match.venue?.name}`);
    }
    if (!section.active) {
      throw new BadRequestException(`La localidad "${section.name}" está inactiva`);
    }
  }

  // Reserva el cupo dentro de una transacción que bloquea la localidad: dos compras simultáneas no pueden sobrevender
  private reserveSeat(ticket: Ticket): Promise<Ticket> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT id FROM venue_sections WHERE id = ? FOR UPDATE', [ticket.section.id]);
      const taken = await manager.getRepository(Ticket).countBy({
        match: { id: ticket.match.id },
        section: { id: ticket.section.id },
        status: In(SEAT_HOLDING_STATUSES),
      });
      if (taken >= ticket.section.capacity) {
        throw new ConflictException(`La localidad "${ticket.section.name}" está agotada para este partido`);
      }
      return manager.getRepository(Ticket).save(ticket);
    });
  }

  // Cobra el boleto; si la pasarela lo rechaza, el boleto queda rechazado y el cupo se libera
  private async charge(ticket: Ticket, paymentMethodCode: string, gatewayCode: string): Promise<Ticket> {
    let result: PaymentChargeResult;
    try {
      result = await this.paymentGateway.charge({ reference: ticket.code, amount: ticket.price, paymentMethodCode, gatewayCode });
    } catch (error) {
      await this.markPaymentFailed(ticket);
      throw error;
    }
    if (!result.approved) {
      await this.markPaymentFailed(ticket);
      throw new BadRequestException('La pasarela rechazó el pago: el boleto no se generó');
    }
    ticket.status = TicketStatus.ACTIVE;
    ticket.paidAt = new Date();
    ticket.paymentReference = result.reference;
    return this.ticketsRepository.save(ticket);
  }

  private async markPaymentFailed(ticket: Ticket): Promise<void> {
    ticket.status = TicketStatus.PAYMENT_FAILED;
    await this.ticketsRepository.save(ticket);
  }

  // Código corto y difícil de adivinar, p. ej. TK-9F3A61C2
  private generateCode(): string {
    return `TK-${randomBytes(4).toString('hex').toUpperCase()}`;
  }
}
