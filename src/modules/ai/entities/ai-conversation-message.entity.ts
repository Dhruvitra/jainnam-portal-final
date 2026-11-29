import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

@Entity('ai_conversation_messages')
@Index('IDX_ai_conv_messages_conversationId', ['conversationId'])
@Index('IDX_ai_conv_messages_sessionId_chatId_createdAt', ['sessionId', 'chatId', 'createdAt'])
export class AiConversationMessage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar' })
  conversationId!: string;

  @Column({ type: 'varchar' })
  sessionId!: string;

  @Column({ type: 'varchar' })
  chatId!: string;

  @Column({ type: 'varchar' })
  role!: 'user' | 'model' | 'system';

  @Column({ type: 'varchar' })
  sender!: 'contact' | 'ai' | 'human_agent';

  @Column({ type: 'text' })
  text!: string;

  @Column({ type: 'varchar', nullable: true })
  waMessageId?: string | null;

  @Column({ type: 'int', default: 0 })
  tokensUsed!: number;

  @Column({ type: 'int', default: 0 })
  latencyMs!: number;

  @Column({ type: 'varchar', nullable: true })
  language?: string | null;

  @Column({ type: 'boolean', default: false })
  isAiGenerated!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}
