import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('ai_usage_logs')
@Index('IDX_ai_usage_logs_sessionId_date', ['sessionId', 'date'], { unique: true })
export class AiUsageLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar' })
  sessionId!: string;

  @Column({ type: 'varchar' })
  date!: string; // 'YYYY-MM-DD'

  @Column({ type: 'int', default: 0 })
  requestCount!: number;

  @Column({ type: 'int', default: 0 })
  tokenCount!: number;

  @Column({ type: 'int', default: 0 })
  errorCount!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
