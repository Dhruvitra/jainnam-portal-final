import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { jsonColumnType } from '../../../common/utils/column-types';

export type CrmRole = 'super_admin' | 'admin' | 'sales_manager' | 'sales_agent' | 'operations';

@Entity('crm_team_members')
@Index('IDX_crm_team_email', ['email'], { unique: true })
export class CrmTeamMember {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 150 })
  name!: string;

  @Column({ type: 'varchar', length: 190, unique: true })
  email!: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone?: string | null;

  @Column({ type: 'varchar', length: 40, default: 'sales_agent' })
  role!: CrmRole;

  @Column({ type: jsonColumnType(), default: '[]' })
  permissions!: string[];

  @Column({ type: jsonColumnType(), default: '[]' })
  allowedPages!: string[];

  @Column({ type: 'text', nullable: true })
  passwordHash?: string | null;

  @Column({ type: 'text', nullable: true })
  avatarUrl?: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  apiKeyId?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  department?: string | null;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'integer', default: 0 })
  failedLoginAttempts!: number;

  @Column({ type: 'datetime', nullable: true })
  lockedUntil?: Date | null;

  @Column({ type: 'text', nullable: true })
  totpSecret?: string | null;

  @Column({ type: 'boolean', default: false })
  isMfaEnabled!: boolean;

  @Column({ type: 'datetime', nullable: true })
  lastLoginAt?: Date | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  lastLoginIp?: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
