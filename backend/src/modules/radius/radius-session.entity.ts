import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';

@Entity('radius_sessions')
@Index(['organizationId', 'username', 'startedAt'])
export class RadiusSession extends BaseEntity {
  @Column()
  organizationId!: string;

  @Column()
  username!: string;

  @Column({ nullable: true })
  customerId?: string;

  @Column({ nullable: true })
  framedIp?: string;

  @Column({ nullable: true })
  nasIp?: string;

  @Column({ type: 'timestamptz' })
  startedAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  stoppedAt?: Date;

  @Column({ type: 'bigint', default: 0 })
  inputOctets!: string;

  @Column({ type: 'bigint', default: 0 })
  outputOctets!: string;

  @Column({ type: 'jsonb', default: {} })
  raw!: Record<string, unknown>;
}
