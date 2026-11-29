import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { dateColumnType, jsonColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

export type QuotationStatus = 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'expired';

@Entity('crm_quotations')
@Index('IDX_crm_quotations_quotationNumber', ['quotationNumber'], { unique: true })
@Index('IDX_crm_quotations_contactId', ['contactId'])
@Index('IDX_crm_quotations_status', ['status'])
@Index('IDX_crm_quotations_whatsappAccountId', ['whatsappAccountId'])
export class CrmQuotation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  quotationNumber!: string;

  @Column({ type: 'varchar', length: 36 })
  contactId!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  whatsappAccountId?: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  businessName?: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  businessNumber?: string | null;

  @Column({ type: 'varchar', length: 190, nullable: true })
  businessEmail?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  businessWebsite?: string | null;

  @Column({ type: 'text', nullable: true })
  businessAddress?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  businessLogoUrl?: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  packageId?: string | null;

  @Column({ type: 'varchar', length: 150 })
  customerName!: string;

  @Column({ type: 'varchar', length: 40 })
  contactNumber!: string;

  @Column({ type: 'varchar', length: 150 })
  destination!: string;

  @Column({ type: 'varchar', length: 200 })
  packageName!: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  travelDate?: string | null;

  @Column({ type: 'int', default: 2 })
  travellers!: number;

  @Column({ type: 'int', default: 1 })
  rooms!: number;

  @Column({ type: 'float', default: 0 })
  packagePrice!: number;

  @Column({ type: jsonColumnType(), default: '[]' })
  additionalServices!: Array<{ name: string; amount: number }>;

  @Column({ type: 'float', default: 0 })
  discount!: number;

  @Column({ type: 'float', default: 0 })
  taxes!: number;

  @Column({ type: 'float', default: 0 })
  totalAmount!: number;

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

  @Column({ type: 'varchar', length: 50, nullable: true })
  validUntil?: string | null;

  @Column({ type: 'text', nullable: true })
  termsAndConditions?: string | null;

  @Column({ type: 'varchar', length: 30, default: 'draft' })
  status!: QuotationStatus;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  sentAt?: Date | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  createdById?: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
