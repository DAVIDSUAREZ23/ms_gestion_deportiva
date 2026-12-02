import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Fan } from '../../fans/entities/fan.entity';
import { PaymentMethod } from '../../payments/entities/payment-method.entity';
import { FanPaymentAccountType } from '../fan-payment-methods.constants';

// Método de pago guardado por un aficionado (tarjeta, PSE o Nequi).
// Nunca se almacena el número completo ni el CVV: solo la máscara y una huella para detectar duplicados.
@Entity('fan_payment_methods')
@Index('idx_fan_payment_methods_fan', ['fan'])
export class FanPaymentMethod {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Fan, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'fan_id' })
  fan!: Fan;

  @ManyToOne(() => PaymentMethod, { nullable: false, onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'payment_method_id' })
  paymentMethod!: PaymentMethod;

  // Nombre que le da el aficionado, p. ej. "Visa principal"
  @Column({ type: 'varchar', length: 60, nullable: true })
  alias!: string | null;

  @Column({ name: 'holder_name', length: 100 })
  holderName!: string;

  @Column({ type: 'varchar', length: 4, nullable: true })
  last4!: string | null;

  @Column({ name: 'masked_number', type: 'varchar', length: 40, nullable: true })
  maskedNumber!: string | null;

  // VISA, MASTERCARD, AMEX... solo para tarjetas
  @Column({ type: 'varchar', length: 20, nullable: true })
  brand!: string | null;

  @Column({ name: 'expiry_month', type: 'tinyint', nullable: true })
  expiryMonth!: number | null;

  @Column({ name: 'expiry_year', type: 'smallint', nullable: true })
  expiryYear!: number | null;

  // Solo PSE
  @Column({ name: 'bank_name', type: 'varchar', length: 60, nullable: true })
  bankName!: string | null;

  @Column({ name: 'account_type', type: 'enum', enum: FanPaymentAccountType, nullable: true })
  accountType!: FanPaymentAccountType | null;

  // Solo Nequi, siempre enmascarado
  @Column({ type: 'varchar', length: 20, nullable: true })
  phone!: string | null;

  // SHA-256 de los datos normalizados. Único mientras el método esté vigente.
  // Al eliminar lógicamente se vuelve NULL para liberar los datos.
  @Column({ type: 'char', length: 64, unique: true, nullable: true })
  fingerprint!: string | null;

  @Column({ default: true })
  active!: boolean;

  // Baja lógica: el registro sigue existiendo para el historial de apuestas
  @Column({ name: 'deleted_at', type: 'datetime', nullable: true })
  deletedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;
}
