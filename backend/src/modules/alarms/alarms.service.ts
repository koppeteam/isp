import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AlarmSeverity, AlarmStatus } from '../../common/enums';
import { Alarm } from './alarm.entity';

@Injectable()
export class AlarmsService {
  constructor(@InjectRepository(Alarm) private readonly alarms: Repository<Alarm>) {}

  list(organizationId: string, status?: AlarmStatus) {
    return this.alarms.find({
      where: { organizationId, ...(status ? { status } : {}) },
      relations: { onu: true },
      order: { createdAt: 'DESC' },
    });
  }

  open(organizationId: string, input: Partial<Alarm>) {
    return this.alarms.save(
      this.alarms.create({
        organizationId,
        severity: input.severity ?? AlarmSeverity.Info,
        status: AlarmStatus.Open,
        type: input.type ?? 'event',
        title: input.title ?? 'Network event',
        description: input.description,
        onuId: input.onuId,
        context: input.context ?? {},
      }),
    );
  }

  async acknowledge(organizationId: string, id: string) {
    await this.alarms.update({ id, organizationId }, { status: AlarmStatus.Acknowledged, acknowledgedAt: new Date() });
    return this.alarms.findOneByOrFail({ id, organizationId });
  }

  async resolve(organizationId: string, id: string) {
    await this.alarms.update({ id, organizationId }, { status: AlarmStatus.Resolved, resolvedAt: new Date() });
    return this.alarms.findOneByOrFail({ id, organizationId });
  }
}
