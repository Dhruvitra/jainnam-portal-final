import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { jsonColumnType } from '../../../common/utils/column-types';

@Entity('crm_exchange_rates')
@Index('IDX_crm_exchange_rates_pair', ['baseCurrency', 'targetCurrency'], { unique: true })
export class ExchangeRateCache {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  baseCurrency!: string;

  @Column({ type: 'varchar', length: 10 })
  targetCurrency!: string;

  @Column({ type: 'float' })
  rate!: number;

  @Column({ type: 'varchar', length: 50, default: 'open_er_api' })
  provider!: string;

  @Column({ type: 'boolean', default: false })
  isStale!: boolean;

  @Column({ type: 'datetime', nullable: true })
  fetchedAt?: Date | null;

  @UpdateDateColumn()
  updatedAt!: Date;
}

@Entity('crm_currency_settings')
export class CrmCurrencySettings {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 50, default: 'open_er_api' })
  provider!: string; // 'open_er_api' | 'frankfurter' | 'exchangerate_api_v6'

  @Column({ type: 'text', nullable: true })
  apiKeyEncrypted?: string | null;

  @Column({ type: jsonColumnType(), default: '["INR","USD","AED","GBP","EUR","SGD","CAD","AUD","THB"]' })
  supportedCurrencies!: string[];

  @Column({ type: 'int', default: 360 })
  cacheTtlMinutes!: number;

  @Column({ type: 'boolean', default: true })
  autoDetectFromPhone!: boolean;

  @Column({ type: 'boolean', default: true })
  enabled!: boolean;

  @UpdateDateColumn()
  updatedAt!: Date;
}

@Entity('crm_currency_conversion_logs')
@Index('IDX_crm_currency_logs_contactId', ['contactId'])
export class CurrencyConversionLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  contactId?: string | null;

  @Column({ type: 'varchar', length: 60, default: 'ai_quote' })
  source!: string;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  baseCurrency!: string;

  @Column({ type: 'varchar', length: 10 })
  targetCurrency!: string;

  @Column({ type: 'float' })
  baseAmount!: number;

  @Column({ type: 'float' })
  convertedAmount!: number;

  @Column({ type: 'float' })
  exchangeRate!: number;

  @Column({ type: 'varchar', length: 50, default: 'open_er_api' })
  provider!: string;

  @CreateDateColumn()
  createdAt!: Date;
}
