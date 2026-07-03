import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';

@Entity('fiber_routes')
@Index(['organizationId', 'name'])
export class FiberRoute extends BaseEntity {
  @Column()
  organizationId!: string;

  @Column()
  name!: string;

  @Column({ type: 'jsonb' })
  geoJson!: Record<string, unknown>;

  @Column({ type: 'numeric', precision: 8, scale: 2, nullable: true })
  lengthMeters?: string;
}
