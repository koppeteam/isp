import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';

@Entity('joint_boxes')
@Index(['organizationId', 'routeId'])
export class JointBox extends BaseEntity {
  @Column()
  organizationId!: string;

  @Column({ nullable: true })
  routeId?: string;

  @Column()
  name!: string;

  @Column({ default: false })
  hasLoop!: boolean;

  @Column({ type: 'numeric', precision: 10, scale: 7 })
  latitude!: string;

  @Column({ type: 'numeric', precision: 10, scale: 7 })
  longitude!: string;
}
