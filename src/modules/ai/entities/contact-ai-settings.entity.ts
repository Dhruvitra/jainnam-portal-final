import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

@Entity('contact_ai_settings')
@Index('IDX_contact_ai_sessionId_chatId', ['sessionId', 'chatId'], { unique: true })
@Index('IDX_contact_ai_chatId', ['chatId'])
export class ContactAiSettings {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar' })
  sessionId!: string;

  @Column({ type: 'varchar' })
  chatId!: string;

  @Column({ type: 'varchar', nullable: true })
  contactName?: string | null;

  @Column({ type: 'boolean', default: true })
  enabled!: boolean;

  @Column({ type: 'boolean', default: false })
  aiPaused!: boolean;

  @Column({ type: 'varchar', nullable: true })
  pausedReason?: string | null;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  pausedAt?: Date | null;

  @Column({ type: 'boolean', default: false })
  isAllowlisted!: boolean;

  @Column({ type: 'boolean', default: false })
  isBlocklisted!: boolean;

  @Column({ type: 'text', nullable: true })
  customPrompt?: string | null;

  @Column({ type: 'varchar', nullable: true })
  preferredLanguage?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  lastRepliedAt?: Date | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
