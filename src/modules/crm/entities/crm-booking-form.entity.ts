import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { dateColumnType, jsonColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

export type BookingFormStatus = 'pending' | 'submitted' | 'expired';

@Entity('crm_booking_forms')
@Index('IDX_crm_booking_forms_token', ['token'], { unique: true })
@Index('IDX_crm_booking_forms_contactId', ['contactId'])
@Index('IDX_crm_booking_forms_status', ['status'])
export class CrmBookingForm {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 64, unique: true })
  token!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  contactId?: string | null;

  @Column({ type: 'varchar', length: 190, nullable: true })
  sessionId?: string | null;

  @Column({ type: 'varchar', length: 190, nullable: true })
  chatId?: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  whatsappAccountId?: string | null;

  @Column({ type: 'varchar', length: 36 })
  packageId!: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  packageCode?: string | null;

  @Column({ type: 'varchar', length: 200 })
  packageName!: string;

  @Column({ type: 'varchar', length: 150 })
  destination!: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  duration?: string | null;

  @Column({ type: 'float', default: 0 })
  packagePrice!: number;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: jsonColumnType(), default: '{}' })
  prefillData!: Record<string, unknown>;

  @Column({ type: jsonColumnType(), nullable: true })
  submittedData?: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  bookingId?: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  bookingNumber?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: BookingFormStatus;

  @Column({ type: 'boolean', default: false })
  isReusable!: boolean;

  @Column({ type: 'varchar', length: 50, default: 'whatsapp_ai' })
  source!: string;

  @Column({ type: dateColumnType(), transformer: DateTransformer })
  expiresAt!: Date;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  submittedAt?: Date | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
