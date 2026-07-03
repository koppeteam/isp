import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { OltUserStatus } from '../../common/enums';
import { Olt } from './olt.entity';

@Entity('olt_users')
@Index(['organizationId', 'oltId', 'username'], { unique: true })
export class OltUser extends BaseEntity {
  @Column()
  organizationId!: string;

  @Column()
  oltId!: string;

  @ManyToOne(() => Olt, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'oltId' })
  olt!: Olt;

  @Column()
  username!: string;

  @Column({ nullable: true })
  privilege?: string;

  @Column({ nullable: true })
  sourceAddress?: string;

  @Column({ type: 'enum', enum: OltUserStatus, default: OltUserStatus.Unknown })
  status!: OltUserStatus;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt?: Date;

  @Column({ type: 'timestamptz', nullable: true })
  lastSeenAt?: Date;

  @Column({ type: 'jsonb', default: {} })
  raw!: Record<string, unknown>;
}
