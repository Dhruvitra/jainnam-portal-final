import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

@Entity('ai_reply_logs')
@Index('IDX_ai_reply_logs_sessionId_createdAt', ['sessionId', 'createdAt'])
@Index('IDX_ai_reply_logs_chatId_createdAt', ['chatId', 'createdAt'])
@Index('IDX_ai_reply_logs_status', ['status'])
export class AiReplyLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar' })
  sessionId!: string;

  @Column({ type: 'varchar' })
  chatId!: string;

  @Column({ type: 'varchar', nullable: true })
  contactName?: string | null;

  @Column({ type: 'text' })
  incomingText!: string;

  @Column({ type: 'text', nullable: true })
  replyText?: string | null;

  @Column({ type: 'varchar' })
  model!: string;

  @Column({ type: 'int', default: 0 })
  tokensUsed!: number;

  @Column({ type: 'int', default: 0 })
  latencyMs!: number;

  @Column({ type: 'varchar' })
  status!: 'success' | 'failed' | 'skipped' | 'rate_limited';

  @Column({ type: 'varchar', length: 30, default: 'SENT' })
  pipelineStatus!: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  readReceiptStatus?: string | null;

  @Column({ type: 'text', nullable: true })
  readReceiptError?: string | null;

  @Column({ type: 'int', default: 0 })
  retryCount!: number;

  @Column({ type: 'int', nullable: true })
  packageSearchCount?: number | null;

  @Column({ type: 'varchar', nullable: true })
  skipReason?: string | null;

  @Column({ type: 'text', nullable: true })
  errorMessage?: string | null;

  @CreateDateColumn()
  createdAt!: Date;
}
