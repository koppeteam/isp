import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';

@Entity('splitters')
@Index(['organizationId', 'routeId'])
export class Splitter extends BaseEntity {
  @Column()
  organizationId!: string;

  @Column({ nullable: true })
  routeId?: string;

  @Column()
  name!: string;

  @Column()
  ratio!: string;

  @Column({ type: 'numeric', precision: 10, scale: 7 })
  latitude!: string;

  @Column({ type: 'numeric', precision: 10, scale: 7 })
  longitude!: string;
}
