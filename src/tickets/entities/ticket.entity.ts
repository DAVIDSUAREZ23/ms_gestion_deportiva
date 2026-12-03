import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { DecimalTransformer } from '../../common/transformers/decimal.transformer';
import { Fan } from '../../fans/entities/fan.entity';
import { FanPaymentMethod } from '../../fan-payment-methods/entities/fan-payment-method.entity';
import { Match } from '../../matches/entities/match.entity';
import { PaymentGateway } from '../../payments/entities/payment-gateway.entity';
import { VenueSection } from '../../venue-sections/entities/venue-section.entity';

export enum TicketStatus {
  // Cupo reservado mientras la pasarela responde
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  // Pago aprobado: el boleto es válido para entrar
  ACTIVE = 'ACTIVE',
  // La pasarela rechazó el pago: el cupo se libera
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  CANCELLED = 'CANCELLED',
}

// Estados que ocupan un cupo de la localidad
export const SEAT_HOLDING_STATUSES = [TicketStatus.PENDING_PAYMENT, TicketStatus.ACTIVE];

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

  // Método guardado con el que se pagó; si luego se borra, el boleto conserva la etiqueta de abajo
  @ManyToOne(() => FanPaymentMethod, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'fan_payment_method_id' })
  fanPaymentMethod!: FanPaymentMethod | null;

  // Pasarela que procesó el pago (null en boletos anteriores al pago electrónico)
  @ManyToOne(() => PaymentGateway, { nullable: true, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'payment_gateway_id' })
  paymentGateway!: PaymentGateway | null;

  // Etiqueta congelada del método usado, p. ej. "Visa **** 4242"
  @Column({ name: 'payment_method_label', type: 'varchar', length: 80, nullable: true })
  paymentMethodLabel!: string | null;

  // Referencia que devuelve la pasarela; única para no registrar dos veces el mismo pago
  @Column({ name: 'payment_reference', type: 'varchar', length: 100, unique: true, nullable: true })
  paymentReference!: string | null;

  @CreateDateColumn({ name: 'purchased_at', type: 'datetime' })
  purchasedAt!: Date;

  @Column({ name: 'paid_at', type: 'datetime', nullable: true })
  paidAt!: Date | null;

  @Column({ name: 'cancelled_at', type: 'datetime', nullable: true })
  cancelledAt!: Date | null;
}
