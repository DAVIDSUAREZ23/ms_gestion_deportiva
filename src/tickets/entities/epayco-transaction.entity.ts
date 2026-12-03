import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { DecimalTransformer } from '../../common/transformers/decimal.transformer';
import { Ticket } from './ticket.entity';

// Cómo llegó la confirmación de ePayco
export enum EpaycoConfirmationSource {
  // ePayco llamó directamente a nuestro endpoint de confirmación
  CONFIRMATION = 'CONFIRMATION',
  // El comprador volvió a la página de respuesta y el backend consultó la transacción en ePayco
  RESPONSE = 'RESPONSE',
}

// Constancia de que ePayco confirmó (o rechazó) el pago de un boleto (HU-GE-04)
@Entity('epayco_transactions')
export class EpaycoTransaction {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Ticket, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'ticket_id' })
  ticket!: Ticket;

  // Referencia de ePayco; única para no registrar dos veces la misma transacción
  @Column({ name: 'ref_payco', length: 60, unique: true })
  refPayco!: string;

  @Column({ name: 'transaction_id', length: 60 })
  transactionId!: string;

  @Column({ length: 40 })
  invoice!: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, transformer: DecimalTransformer })
  amount!: number;

  @Column({ length: 5 })
  currency!: string;

  // 1 aceptada, 2 rechazada, 3 pendiente, 4 fallida
  @Column({ name: 'response_code', type: 'tinyint' })
  responseCode!: number;

  @Column({ name: 'response_text', type: 'varchar', length: 120, nullable: true })
  responseText!: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  franchise!: string | null;

  @Column({ name: 'approval_code', type: 'varchar', length: 40, nullable: true })
  approvalCode!: string | null;

  @Column({ name: 'test_mode', default: true })
  testMode!: boolean;

  @Column({ type: 'enum', enum: EpaycoConfirmationSource })
  source!: EpaycoConfirmationSource;

  @CreateDateColumn({ name: 'confirmed_at', type: 'datetime' })
  confirmedAt!: Date;
}
