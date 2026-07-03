import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { AlarmSeverity, AlarmStatus } from '../../common/enums';
import { Onu } from '../onus/onu.entity';

@Entity('alarms')
@Index(['organizationId', 'status', 'severity'])
export class Alarm extends BaseEntity {
  @Column()
  organizationId!: string;

  @Column({ nullable: true })
  onuId?: string;

  @ManyToOne(() => Onu, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'onuId' })
  onu?: Onu;

  @Column({ type: 'enum', enum: AlarmSeverity })
  severity!: AlarmSeverity;

  @Column({ type: 'enum', enum: AlarmStatus, default: AlarmStatus.Open })
  status!: AlarmStatus;

  @Column()
  type!: string;

  @Column()
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'jsonb', default: {} })
  context!: Record<string, unknown>;

  @Column({ type: 'timestamptz', nullable: true })
  acknowledgedAt?: Date;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt?: Date;
}
