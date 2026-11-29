import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';
import { jsonColumnType } from '../../../common/utils/column-types';

@Entity('crm_lead_activities')
@Index('IDX_crm_lead_activities_contactId', ['contactId'])
@Index('IDX_crm_lead_activities_createdAt', ['createdAt'])
export class CrmLeadActivity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 36 })
  contactId!: string;

  @Column({ type: 'varchar', length: 60 })
  type!: string; // 'status_change' | 'note' | 'quotation_sent' | 'booking_created' | 'ai_extracted' | 'assigned' | 'follow_up'

  @Column({ type: 'varchar', length: 40, nullable: true })
  oldStatus?: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  newStatus?: string | null;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  performedById?: string | null;

  @Column({ type: jsonColumnType(), nullable: true })
  metadata?: Record<string, unknown> | null;

  @CreateDateColumn()
  createdAt!: Date;
}
