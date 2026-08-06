import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';

@Entity('onu_sync_snapshots')
@Index(['organizationId'], { unique: true })
export class OnuSyncSnapshot extends BaseEntity {
  @Column()
  organizationId!: string;

  @Column({ type: 'jsonb' })
  response!: unknown;
}
