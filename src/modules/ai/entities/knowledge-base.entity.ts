import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('knowledge_base')
@Index('IDX_knowledge_base_sessionId', ['sessionId'])
@Index('IDX_knowledge_base_category', ['category'])
export class KnowledgeBase {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Session ID this knowledge applies to. If null, applies globally to all sessions. */
  @Column({ type: 'varchar', nullable: true })
  sessionId?: string | null;

  @Column({ type: 'varchar' })
  title!: string;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'varchar', default: 'general' })
  category!: string;

  @Column({ type: 'varchar', nullable: true })
  tags?: string | null;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
