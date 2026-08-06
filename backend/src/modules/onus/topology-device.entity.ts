import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { TopologyDeviceType } from '../../common/enums';
import { Customer } from './customer.entity';

@Entity('topology_devices')
@Index(['organizationId', 'type'])
@Index(['organizationId', 'serialNumber'])
export class TopologyDevice extends BaseEntity {
  @Column()
  organizationId!: string;

  @Column({ type: 'enum', enum: TopologyDeviceType, enumName: 'topology_device_type' })
  type!: TopologyDeviceType;

  @Column()
  name!: string;

  @Column({ nullable: true })
  parentId?: string;

  @ManyToOne(() => TopologyDevice, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parentId' })
  parent?: TopologyDevice;

  @Column({ nullable: true })
  customerId?: string;

  @ManyToOne(() => Customer, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'customerId' })
  customer?: Customer;

  @Column({ nullable: true })
  serialNumber?: string;

  @Column({ nullable: true })
  model?: string;

  @Column({ type: 'numeric', precision: 10, scale: 7 })
  latitude!: string;

  @Column({ type: 'numeric', precision: 10, scale: 7 })
  longitude!: string;

  @Column({ type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;
}
