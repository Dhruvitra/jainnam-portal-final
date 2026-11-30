import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { jsonColumnType } from '../../../common/utils/column-types';

@Entity('lead_form_submissions')
@Index('IDX_lfs_formId', ['formId'])
@Index('IDX_lfs_contactId', ['contactId'])
@Index('IDX_lfs_createdAt', ['createdAt'])
@Index('IDX_lfs_leadSource', ['leadSource'])
export class LeadFormSubmission {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 36 })
  formId!: string;

  /** Resolved CrmContact.id — null until contact is created/matched */
  @Column({ type: 'varchar', length: 36, nullable: true })
  contactId?: string | null;

  /** Selected package ID, if applicable */
  @Column({ type: 'varchar', length: 36, nullable: true })
  packageId?: string | null;

  /** Raw form submission data from customer */
  @Column({ type: jsonColumnType(), default: '{}' })
  submittedData!: Record<string, unknown>;

  /** Source: whatsapp_ai | facebook_ads | instagram_ads | google_ads | website | organic */
  @Column({ type: 'varchar', length: 60, default: 'website' })
  leadSource!: string;

  // UTM parameters
  @Column({ type: 'varchar', length: 200, nullable: true })
  utmSource?: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  utmMedium?: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  utmCampaign?: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  utmContent?: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  utmTerm?: string | null;

  // Ad click IDs
  @Column({ type: 'varchar', length: 200, nullable: true })
  fbclid?: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  gclid?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  landingUrl?: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  ipAddress?: string | null;

  /** Name of the lead form at time of submission (snapshot) */
  @Column({ type: 'varchar', length: 200, nullable: true })
  formTitle?: string | null;

  @CreateDateColumn()
  createdAt!: Date;
}

