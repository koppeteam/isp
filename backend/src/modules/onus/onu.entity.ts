import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, OneToOne } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { OnuOperationalStatus } from '../../common/enums';
import { Splitter } from '../fiber/splitter.entity';
import { Pon } from '../olts/pon.entity';
import { CpeDevice } from './cpe-device.entity';
import { Customer } from './customer.entity';

@Entity('onus')
@Index(['organizationId', 'serialNumber'], { unique: true })
@Index(['organizationId', 'status'])
export class Onu extends BaseEntity {
  @Column()
  organizationId!: string;

  @Column()
  ponId!: string;

  @ManyToOne(() => Pon, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ponId' })
  pon!: Pon;

  @Column({ nullable: true })
  customerId?: string;

  @OneToOne(() => Customer, { nullable: true })
  @JoinColumn({ name: 'customerId' })
  customer?: Customer;

  @Column({ nullable: true })
  splitterId?: string;

  @ManyToOne(() => Splitter, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'splitterId' })
  splitter?: Splitter;

  @OneToMany(() => CpeDevice, (device) => device.onu)
  devices?: CpeDevice[];

  @Column()
  serialNumber!: string;

  @Column({ nullable: true })
  onuIndex?: string;

  @Column({ type: 'enum', enum: OnuOperationalStatus, enumName: 'onu_status', default: OnuOperationalStatus.Unknown })
  status!: OnuOperationalStatus;

  @Column({ type: 'numeric', precision: 6, scale: 2, nullable: true })
  lastRxPower?: string;

  @Column({ type: 'timestamptz', nullable: true })
  lastSeenAt?: Date;

  @Column({ type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;
}
