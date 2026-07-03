import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { OnuOperationalStatus } from '../../common/enums';
import { Onu } from '../onus/onu.entity';

@Entity('onu_history')
@Index(['organizationId', 'onuId', 'sampledAt'])
export class OnuHistory {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  organizationId!: string;

  @Column()
  onuId!: string;

  @ManyToOne(() => Onu, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'onuId' })
  onu!: Onu;

  @Column({ type: 'enum', enum: OnuOperationalStatus })
  status!: OnuOperationalStatus;

  @Column({ type: 'numeric', precision: 6, scale: 2, nullable: true })
  rxPower?: string;

  @Column({ type: 'jsonb', default: {} })
  raw!: Record<string, unknown>;

  @Column({ type: 'timestamptz' })
  sampledAt!: Date;
}
