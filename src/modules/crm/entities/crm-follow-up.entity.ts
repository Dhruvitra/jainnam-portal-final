import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

export type FollowUpType = 'follow_up' | 'call';
export type FollowUpStatus = 'pending' | 'completed' | 'overdue' | 'cancelled';

@Entity('crm_follow_ups')
@Index('IDX_crm_follow_ups_contactId', ['contactId'])
@Index('IDX_crm_follow_ups_status', ['status'])
@Index('IDX_crm_follow_ups_scheduledAt', ['scheduledAt'])
@Index('IDX_crm_follow_ups_whatsappAccountId', ['whatsappAccountId'])
export class CrmFollowUp {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 36 })
  contactId!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  whatsappAccountId?: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  conversationId?: string | null;

  @Column({ type: 'varchar', length: 30, default: 'follow_up' })
  type!: FollowUpType;

  @Column({ type: dateColumnType(), transformer: DateTransformer })
  scheduledAt!: Date;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  completedAt?: Date | null;

  @Column({ type: 'varchar', length: 30, default: 'pending' })
  status!: FollowUpStatus;

  @Column({ type: 'varchar', length: 36, nullable: true })
  assignedAgentId?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ type: 'boolean', default: false })
  reminderSent!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
