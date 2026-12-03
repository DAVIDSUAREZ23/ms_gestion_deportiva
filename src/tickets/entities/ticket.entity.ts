import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { DecimalTransformer } from '../../common/transformers/decimal.transformer';
import { Fan } from '../../fans/entities/fan.entity';
import { Match } from '../../matches/entities/match.entity';
import { PaymentGateway } from '../../payments/entities/payment-gateway.entity';
import { VenueSection } from '../../venue-sections/entities/venue-section.entity';

export enum TicketStatus {
  // Cupo reservado mientras el aficionado paga en ePayco (vence a los pocos minutos)
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  // ePayco confirmó el pago: el boleto es válido para entrar
  ACTIVE = 'ACTIVE',
  // ePayco rechazó el pago: el cupo se libera
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  CANCELLED = 'CANCELLED',
}

// Minutos que se guarda el cupo mientras el aficionado paga en ePayco
export const RESERVATION_MINUTES = 15;

// Boleto de un aficionado para un partido en una localidad del escenario; se conserva aunque se cancele
@Entity('tickets')
export class Ticket {
  @PrimaryGeneratedColumn()
  id!: number;

  // Código que presenta el aficionado en la entrada
  @Column({ length: 20, unique: true })
  code!: string;

  @ManyToOne(() => Match, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'match_id' })
  match!: Match;

  @ManyToOne(() => Fan, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'fan_id' })
  fan!: Fan;

  @ManyToOne(() => VenueSection, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'section_id' })
  section!: VenueSection;

  // Precio de la localidad al momento de la compra (no cambia si luego cambia el precio)
  @Column({ type: 'decimal', precision: 12, scale: 2, transformer: DecimalTransformer })
  price!: number;

  @Column({ type: 'enum', enum: TicketStatus, default: TicketStatus.ACTIVE })
  status!: TicketStatus;

  // Pasarela que procesó el pago (ePayco; null en boletos anteriores al pago electrónico)
  @ManyToOne(() => PaymentGateway, { nullable: true, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'payment_gateway_id' })
  paymentGateway!: PaymentGateway | null;

  // Medio con el que se pagó según ePayco, p. ej. "VISA"
  @Column({ name: 'payment_method_label', type: 'varchar', length: 80, nullable: true })
  paymentMethodLabel!: string | null;

  // Referencia de ePayco (ref_payco); única para no registrar dos veces el mismo pago
  @Column({ name: 'payment_reference', type: 'varchar', length: 100, unique: true, nullable: true })
  paymentReference!: string | null;

  @CreateDateColumn({ name: 'purchased_at', type: 'datetime' })
  purchasedAt!: Date;

  @Column({ name: 'paid_at', type: 'datetime', nullable: true })
  paidAt!: Date | null;

  // Hasta cuándo se guarda el cupo de un boleto pendiente de pago; vencido, el cupo vuelve a estar disponible
  @Column({ name: 'reservation_expires_at', type: 'datetime', nullable: true })
  reservationExpiresAt!: Date | null;

  @Column({ name: 'cancelled_at', type: 'datetime', nullable: true })
  cancelledAt!: Date | null;
}
