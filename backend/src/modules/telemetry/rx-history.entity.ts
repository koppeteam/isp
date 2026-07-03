import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Onu } from '../onus/onu.entity';

@Entity('rx_history')
@Index(['organizationId', 'onuId', 'sampledAt'])
export class RxHistory {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  organizationId!: string;

  @Column()
  onuId!: string;

  @ManyToOne(() => Onu, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'onuId' })
  onu!: Onu;

  @Column({ type: 'numeric', precision: 6, scale: 2 })
  rxPower!: string;

  @Column({ type: 'timestamptz' })
  sampledAt!: Date;
}
