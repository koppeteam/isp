import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { OltAccessProtocol, OltCredentialStatus } from '../../common/enums';
import { Olt } from './olt.entity';

@Entity('olt_credentials')
@Index(['organizationId', 'oltId', 'username'])
export class OltCredential extends BaseEntity {
  @Column()
  organizationId!: string;

  @Column()
  oltId!: string;

  @ManyToOne(() => Olt, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'oltId' })
  olt!: Olt;

  @Column()
  label!: string;

  @Column({ type: 'enum', enum: OltAccessProtocol, default: OltAccessProtocol.Ssh })
  protocol!: OltAccessProtocol;

  @Column({ default: 22 })
  port!: number;

  @Column()
  username!: string;

  @Column({ select: false })
  passwordSecret!: string;

  @Column({ select: false, nullable: true })
  enablePasswordSecret?: string;

  @Column({ type: 'enum', enum: OltCredentialStatus, default: OltCredentialStatus.Unknown })
  status!: OltCredentialStatus;

  @Column({ type: 'timestamptz', nullable: true })
  lastAuthAt?: Date;

  @Column({ type: 'timestamptz', nullable: true })
  lastAuthFailedAt?: Date;

  @Column({ type: 'text', nullable: true })
  lastError?: string;
}
