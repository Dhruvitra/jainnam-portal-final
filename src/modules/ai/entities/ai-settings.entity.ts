import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('ai_settings')
@Index('IDX_ai_settings_sessionId', ['sessionId'], { unique: true })
export class AiSettings {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Session ID this configuration belongs to. NULL represents global fallback settings. */
  @Column({ type: 'varchar', nullable: true })
  sessionId?: string | null;

  @Column({ type: 'boolean', default: true })
  enabled!: boolean;

  /** Encrypted or stored API key; if null, uses GEMINI_API_KEY environment variable. */
  @Column({ type: 'varchar', nullable: true })
  geminiApiKey?: string | null;

  @Column({ type: 'varchar', default: 'gemini-flash-lite-latest' })
  model!: string;

  @Column({ type: 'varchar', default: 'friendly' })
  personality!: string;

  @Column({ type: 'varchar', default: 'AI Assistant' })
  botName!: string;

  @Column({ type: 'text', nullable: true })
  systemInstructions?: string | null;

  @Column({ type: 'varchar', default: 'auto' })
  defaultLanguage!: string;

  @Column({ type: 'float', default: 0.7 })
  temperature!: number;

  @Column({ type: 'int', default: 500 })
  maxTokens!: number;

  @Column({ type: 'int', default: 10 })
  contextLength!: number;

  @Column({ type: 'int', default: 1 })
  replyDelaySeconds!: number;

  @Column({ type: 'int', default: 10 })
  rateLimitPerMinute!: number;

  @Column({ type: 'int', default: 1000 })
  dailyLimit!: number;

  @Column({ type: 'boolean', default: true })
  ignoreGroups!: boolean;

  @Column({ type: 'boolean', default: false })
  allowlistOnly!: boolean;

  @Column({ type: 'text', nullable: true })
  welcomeMessage?: string | null;

  @Column({ type: 'text', nullable: true })
  awayMessage?: string | null;

  @Column({
    type: 'text',
    default: 'I am currently unable to process your request. A team member will assist you shortly.',
  })
  fallbackMessage!: string;

  @Column({
    type: 'text',
    default: 'Thank you for your message. Currently, I can understand and reply to text messages best.',
  })
  unsupportedTypeMessage!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
