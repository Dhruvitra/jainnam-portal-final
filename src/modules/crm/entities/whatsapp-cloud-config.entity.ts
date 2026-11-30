import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

@Entity('whatsapp_cloud_configs')
export class WhatsAppCloudConfig {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 120, default: 'ONE TRAVELA – MAIN' })
  accountName!: string;

  @Column({ type: 'varchar', length: 150, default: 'One Travela' })
  businessName!: string;

  @Column({ type: 'varchar', length: 40, nullable: true })
  displayPhoneNumber?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  phoneNumberId?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  wabaId?: string | null;

  @Column({ type: 'text', nullable: true })
  accessTokenEncrypted?: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  webhookVerifyToken?: string | null;

  @Column({ type: 'text', nullable: true })
  businessProfile?: string | null;

  @Column({ type: 'varchar', length: 190, nullable: true })
  businessEmail?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  businessWebsite?: string | null;

  @Column({ type: 'text', nullable: true })
  businessAddress?: string | null;

  @Column({ type: 'text', nullable: true })
  termsAndConditions?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  logoUrl?: string | null;

  @Column({ type: 'boolean', default: false })
  isDefault!: boolean;

  @Column({ type: 'boolean', default: false })
  isEnabled!: boolean;

  @Column({ type: 'boolean', default: true })
  autoReply!: boolean;

  @Column({ type: 'boolean', default: true })
  autoLeadCreation!: boolean;

  @Column({ type: 'boolean', default: true })
  autoLeadClassification!: boolean;

  @Column({ type: 'boolean', default: true })
  packageMatching!: boolean;

  @Column({ type: 'boolean', default: true })
  followUpReminders!: boolean;

  @Column({ type: 'boolean', default: true })
  aiEnabled!: boolean;

  @Column({ type: 'text', nullable: true })
  aiSystemInstructions?: string | null;

  @Column({ type: 'text', nullable: true })
  aiWelcomeMessage?: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  aiCommunicationStyle?: string | null;

  @Column({ type: 'text', nullable: true })
  aiHandoverRules?: string | null;

  @Column({ type: 'text', nullable: true })
  availablePackagesNote?: string | null;

  @Column({ type: 'varchar', length: 50, default: 'not_configured' })
  connectionStatus!: string; // 'not_configured' | 'connecting' | 'connected' | 'disconnected' | 'auth_error' | 'webhook_error' | 'error'

  @Column({ type: 'text', nullable: true })
  lastError?: string | null;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  lastVerifiedAt?: Date | null;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  lastConnectedAt?: Date | null;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  lastWebhookAt?: Date | null;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  lastMessageAt?: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  googleSheetWebhookUrl?: string | null;

  @Column({ type: 'boolean', default: false })
  googleSheetAutoSync!: boolean;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  googleSheetLastSyncAt?: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  googleSheetLastStatus?: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
