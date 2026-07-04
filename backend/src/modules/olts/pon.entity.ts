import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { Olt } from './olt.entity';

@Entity('pons')
@Index(['oltId', 'slot', 'port'], { unique: true })
export class Pon extends BaseEntity {
  @Column()
  oltId!: string;

  @ManyToOne(() => Olt, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'oltId' })
  olt!: Olt;

  @Column()
  organizationId!: string;

  @Column()
  slot!: number;

  @Column()
  port!: number;

  @Column({ nullable: true })
  label?: string;

  @Column({ type: 'jsonb', default: {} })
  metadata!: Record<string, unknown>;
}
