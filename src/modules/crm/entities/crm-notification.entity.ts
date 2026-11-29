import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

@Entity('crm_notifications')
@Index('IDX_crm_notifications_isRead', ['isRead'])
export class CrmNotification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 180 })
  title!: string;

  @Column({ type: 'text' })
  message!: string;

  @Column({ type: 'varchar', length: 50, default: 'info' })
  type!: string; // 'lead' | 'quotation' | 'booking' | 'follow_up' | 'ai' | 'info'

  @Column({ type: 'varchar', length: 50, nullable: true })
  entityType?: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  entityId?: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  recipientId?: string | null;

  @Column({ type: 'boolean', default: false })
  isRead!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}
