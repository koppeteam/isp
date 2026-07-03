import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { CpeDeviceType } from '../../common/enums';
import { Splitter } from '../fiber/splitter.entity';
import { Organization } from '../organizations/organization.entity';
import { Customer } from './customer.entity';
import { Onu } from './onu.entity';

@Entity('cpe_devices')
@Index(['organizationId', 'customerId'])
@Index(['organizationId', 'onuId'])
@Index(['organizationId', 'splitterId'])
@Index(['organizationId', 'serialNumber'])
export class CpeDevice extends BaseEntity {
  @Column()
  organizationId!: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization!: Organization;

  @Column({ nullable: true })
  customerId?: string;

  @ManyToOne(() => Customer, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'customerId' })
  customer?: Customer;

  @Column({ nullable: true })
  onuId?: string;

  @ManyToOne(() => Onu, (onu) => onu.devices, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'onuId' })
  onu?: Onu;

  @Column({ nullable: true })
  splitterId?: string;

  @ManyToOne(() => Splitter, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'splitterId' })
  splitter?: Splitter;

  @Column({ type: 'enum', enum: CpeDeviceType, enumName: 'cpe_device_type', default: CpeDeviceType.Router })
  type!: CpeDeviceType;

  @Column()
  label!: string;

  @Column({ nullable: true })
  brand?: string;

  @Column({ nullable: true })
  model?: string;

  @Column({ nullable: true })
  serialNumber?: string;

  @Column({ nullable: true })
  macAddress?: string;

  @Column({ nullable: true })
  managementIp?: string;

  @Column({ nullable: true })
  wifiSsid?: string;

  @Column({ type: 'timestamptz', nullable: true })
  installedAt?: Date;

  @Column({ type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;
}
