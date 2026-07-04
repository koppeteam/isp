import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { OltVendor } from '../../common/enums';
import { Organization } from '../organizations/organization.entity';

@Entity('olts')
@Index(['organizationId', 'managementIp'], { unique: true })
export class Olt extends BaseEntity {
  @Column()
  organizationId!: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization!: Organization;

  @Column()
  name!: string;

  @Column({ type: 'enum', enum: OltVendor })
  vendor!: OltVendor;

  @Column()
  model!: string;

  @Column()
  managementIp!: string;

  @Column({ nullable: true })
  siteName?: string;

  @Column({ type: 'numeric', precision: 10, scale: 7, nullable: true })
  latitude?: string;

  @Column({ type: 'numeric', precision: 10, scale: 7, nullable: true })
  longitude?: string;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ type: 'jsonb', default: {} })
  pollingProfile!: Record<string, unknown>;

  @Column({ type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;
}
