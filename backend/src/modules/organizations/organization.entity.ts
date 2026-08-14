import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';

type DefaultMapView = { lat: number; lng: number; zoom: number; mapView: 'satellite' | 'light' };

@Entity('organizations')
export class Organization extends BaseEntity {
  @Column()
  name!: string;

  @Index({ unique: true })
  @Column()
  slug!: string;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ type: 'jsonb', nullable: true, default: null })
  defaultMapView?: DefaultMapView | null;
}
