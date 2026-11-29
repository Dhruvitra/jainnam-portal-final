import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export type BookingStatus = 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'partially_paid' | 'paid' | 'refunded';

@Entity('crm_bookings')
@Index('IDX_crm_bookings_bookingNumber', ['bookingNumber'], { unique: true })
@Index('IDX_crm_bookings_contactId', ['contactId'])
@Index('IDX_crm_bookings_bookingStatus', ['bookingStatus'])
@Index('IDX_crm_bookings_travelDate', ['travelDate'])
@Index('IDX_crm_bookings_whatsappAccountId', ['whatsappAccountId'])
export class CrmBooking {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  bookingNumber!: string;

  @Column({ type: 'varchar', length: 36 })
  contactId!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  whatsappAccountId?: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  businessName?: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  businessNumber?: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  packageId?: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  quotationId?: string | null;

  @Column({ type: 'varchar', length: 150 })
  customerName!: string;

  @Column({ type: 'varchar', length: 40 })
  contactNumber!: string;

  @Column({ type: 'varchar', length: 200 })
  packageName!: string;

  @Column({ type: 'varchar', length: 150 })
  destination!: string;

  @Column({ type: 'varchar', length: 50 })
  travelDate!: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  returnDate?: string | null;

  @Column({ type: 'int', default: 2 })
  adults!: number;

  @Column({ type: 'int', default: 0 })
  children!: number;

  @Column({ type: 'int', default: 1 })
  rooms!: number;

  @Column({ type: 'float', default: 0 })
  totalAmount!: number;

  @Column({ type: 'float', default: 0 })
  advancePayment!: number;

  @Column({ type: 'float', default: 0 })
  remainingPayment!: number;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  baseCurrency!: string;

  @Column({ type: 'float', nullable: true })
  baseTotalAmount?: number | null;

  @Column({ type: 'float', nullable: true })
  exchangeRate?: number | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  exchangeRateAt?: string | null;

  @Column({ type: 'varchar', length: 30, default: 'unpaid' })
  paymentStatus!: PaymentStatus;

  @Column({ type: 'varchar', length: 30, default: 'pending' })
  bookingStatus!: BookingStatus;

  @Column({ type: 'varchar', length: 36, nullable: true })
  assignedAgentId?: string | null;

  @Column({ type: 'varchar', length: 50 })
  bookingDate!: string;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
