import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

@Entity('ai_conversations')
@Index('IDX_ai_conversations_sessionId_chatId', ['sessionId', 'chatId'], { unique: true })
@Index('IDX_ai_conversations_lastMessageAt', ['lastMessageAt'])
@Index('IDX_ai_conversations_whatsappAccountId', ['whatsappAccountId'])
export class AiConversation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar' })
  sessionId!: string;

  @Column({ type: 'varchar' })
  chatId!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  whatsappAccountId?: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  whatsappAccountName?: string | null;

  @Column({ type: 'varchar', nullable: true })
  contactName?: string | null;

  @Column({ type: 'varchar', default: 'active' })
  status!: string; // 'active', 'paused', 'closed'

  @Column({ type: 'int', default: 0 })
  totalMessages!: number;

  @Column({ type: 'int', default: 0 })
  totalTokensUsed!: number;

  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer })
  lastMessageAt?: Date | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
