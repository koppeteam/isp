import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { UserRole } from '../../common/enums';
import { Organization } from '../organizations/organization.entity';

@Entity('users')
@Index(['organizationId', 'email'], { unique: true })
export class User extends BaseEntity {
  @Column()
  organizationId!: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization!: Organization;

  @Column()
  name!: string;

  @Column()
  email!: string;

  @Column()
  passwordHash!: string;

  @Column({ type: 'text', array: true, default: [UserRole.Viewer] })
  roles!: UserRole[];

  @Column({ default: true })
  isActive!: boolean;
}
