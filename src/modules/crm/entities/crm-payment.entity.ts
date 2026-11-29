import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';
import { dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

@Entity('crm_payments')
@Index('IDX_crm_payments_bookingId', ['bookingId'])
export class CrmPayment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 36 })
  bookingId!: string;

  @Column({ type: 'float' })
  amount!: number;

  @Column({ type: 'varchar', length: 50, default: 'bank_transfer' })
  method!: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  reference?: string | null;

  @Column({ type: dateColumnType(), transformer: DateTransformer })
  paidAt!: Date;

  @Column({ type: 'varchar', length: 36, nullable: true })
  recordedById?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn()
  createdAt!: Date;
}
