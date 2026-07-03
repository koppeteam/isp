import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { OltEventType } from '../../common/enums';
import { Olt } from './olt.entity';

@Entity('olt_events')
@Index(['organizationId', 'oltId', 'happenedAt'])
export class OltEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  organizationId!: string;

  @Column()
  oltId!: string;

  @ManyToOne(() => Olt, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'oltId' })
  olt!: Olt;

  @Column({ type: 'enum', enum: OltEventType })
  type!: OltEventType;

  @Column()
  title!: string;

  @Column({ type: 'text', nullable: true })
  message?: string;

  @Column({ type: 'jsonb', default: {} })
  context!: Record<string, unknown>;

  @Column({ type: 'timestamptz' })
  happenedAt!: Date;
}
