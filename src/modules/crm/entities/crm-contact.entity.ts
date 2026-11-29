import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

export type LeadStatus =
  | 'new'
  | 'qualified'
  | 'engaged'
  | 'hot'
  | 'quote_sent'
  | 'call_scheduled'
  | 'booked'
  | 'past_customer'
  | 'cold'
  | 'lost';

@Entity('crm_contacts')
@Index('IDX_crm_contacts_whatsappNumber', ['whatsappNumber'])
@Index('IDX_crm_contacts_chatId', ['chatId'])
@Index('IDX_crm_contacts_leadStatus', ['leadStatus'])
@Index('IDX_crm_contacts_assignedAgentId', ['assignedAgentId'])
@Index('IDX_crm_contacts_destination', ['destination'])
@Index('IDX_crm_contacts_originAccountId', ['originAccountId'])
export class CrmContact {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 150 })
  name!: string;

  @Column({ type: 'varchar', length: 40 })
  whatsappNumber!: string;

  @Column({ type: 'varchar', length: 40, nullable: true })
  phoneE164?: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  phoneCountryCode?: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  country?: string | null;

  @Column({ type: 'varchar', length: 190, nullable: true })
  chatId?: string | null;

  @Column({ type: 'varchar', length: 190, nullable: true })
  sessionId?: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  originAccountId?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  originAccountName?: string | null;

  @Column({ type: 'varchar', length: 190, nullable: true })
  email?: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  destination?: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  travelStartDate?: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  returnDate?: string | null;

  @Column({ type: 'int', nullable: true })
  adults?: number | null;

  @Column({ type: 'int', nullable: true })
  children?: number | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  childrenAges?: string | null;

  @Column({ type: 'int', nullable: true })
  rooms?: number | null;

  @Column({ type: 'float', nullable: true })
  budget?: number | null;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'varchar', length: 10, nullable: true })
  preferredCurrency?: string | null;

  @Column({ type: 'boolean', default: false })
  currencyConfirmedByCustomer!: boolean;

  @Column({ type: 'varchar', length: 80, nullable: true })
  tripDuration?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  hotelPreference?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  transportPreference?: string | null;

  @Column({ type: 'text', nullable: true })
  specialRequirements?: string | null;

  @Column({ type: 'varchar', length: 40, default: 'new' })
  leadStatus!: LeadStatus;

  @Column({ type: 'varchar', length: 80, default: 'whatsapp' })
  source!: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  campaign?: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  assignedAgentId?: string | null;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  nextFollowUpAt?: Date | null;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  lastContactAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  lastMessagePreview?: string | null;

  @Column({ type: 'text', nullable: true })
  internalNotes?: string | null;

  @Column({ type: 'boolean', default: true })
  aiEnabled!: boolean;

  @Column({ type: 'boolean', default: false })
  optOut!: boolean;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  deletedAt?: Date | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
