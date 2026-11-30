import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { jsonColumnType } from '../../../common/utils/column-types';

export type LeadFormType = 'whatsapp_enquiry' | 'ad_landing_page';
export type LeadFormStatus = 'draft' | 'published' | 'archived';

export interface LeadFormField {
  id: string;
  type: 'text' | 'phone' | 'email' | 'date' | 'select' | 'number' | 'textarea' | 'checkbox';
  label: string;
  placeholder?: string;
  required: boolean;
  options?: string[]; // for select fields
  order: number;
  hidden?: boolean; // hidden/auto-filled fields
}

@Entity('lead_forms')
@Index('IDX_lead_forms_slug', ['slug'], { unique: true })
@Index('IDX_lead_forms_status', ['status'])
@Index('IDX_lead_forms_formType', ['formType'])
export class LeadForm {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 200 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 120, unique: true })
  slug!: string;

  @Column({ type: 'varchar', length: 40, default: 'ad_landing_page' })
  formType!: LeadFormType;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: LeadFormStatus;

  /** JSON array of LeadFormField */
  @Column({ type: jsonColumnType(), default: '[]' })
  fields!: LeadFormField[];

  /** Optional: link to a WhatsApp session for WhatsApp-initiated forms */
  @Column({ type: 'varchar', length: 190, nullable: true })
  sessionId?: string | null;

  /** Optional: link to a specific travel package (for WhatsApp package enquiry forms) */
  @Column({ type: 'varchar', length: 36, nullable: true })
  packageId?: string | null;

  /** Destination pre-fill for ad landing pages */
  @Column({ type: 'varchar', length: 150, nullable: true })
  destination?: string | null;

  /** Brand / campaign header image URL */
  @Column({ type: 'varchar', length: 500, nullable: true })
  headerImageUrl?: string | null;

  /** Thank-you / success message shown after submit */
  @Column({ type: 'text', nullable: true })
  successMessage?: string | null;

  @Column({ type: 'int', default: 0 })
  totalViews!: number;

  @Column({ type: 'int', default: 0 })
  totalSubmissions!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

