import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Queue } from 'bullmq';
import { AlarmSeverity, OnuOperationalStatus } from '../../common/enums';
import { AlarmsService } from '../alarms/alarms.service';
import { Onu } from '../onus/onu.entity';
import { RealtimeService } from '../realtime/realtime.service';
import { AgentOnuSampleDto } from './dto/agent-onu-sample.dto';
import { OnuHistory } from './onu-history.entity';
import { RxHistory } from './rx-history.entity';

@Injectable()
export class TelemetryService {
  constructor(
    @InjectRepository(Onu) private readonly onus: Repository<Onu>,
    @InjectRepository(OnuHistory) private readonly onuHistory: Repository<OnuHistory>,
    @InjectRepository(RxHistory) private readonly rxHistory: Repository<RxHistory>,
    @InjectQueue('telemetry-events') private readonly telemetryEvents: Queue,
    private readonly alarms: AlarmsService,
    private readonly realtime: RealtimeService,
  ) {}

  async ingestOnuSample(dto: AgentOnuSampleDto) {
    const onu = await this.onus.findOne({
      where: { organizationId: dto.organizationId, serialNumber: dto.serialNumber },
    });
    if (!onu) throw new NotFoundException('ONU not registered');

    const sampledAt = new Date(dto.sampledAt);
    const previousStatus = onu.status;
    onu.status = dto.status;
    onu.lastSeenAt = sampledAt;
    if (dto.rxPower !== undefined) onu.lastRxPower = dto.rxPower.toFixed(2);
    await this.onus.save(onu);

    await this.onuHistory.insert({
      organizationId: dto.organizationId,
      onuId: onu.id,
      status: dto.status,
      rxPower: dto.rxPower?.toFixed(2),
      raw: (dto.raw ?? {}) as never,
      sampledAt,
    });
    if (dto.rxPower !== undefined) {
      await this.rxHistory.insert({
        organizationId: dto.organizationId,
        onuId: onu.id,
        rxPower: dto.rxPower.toFixed(2),
        sampledAt,
      });
    }

    const alarm = await this.raiseStatusAlarmIfNeeded(onu, previousStatus, dto.status);
    const payload = { onuId: onu.id, serialNumber: onu.serialNumber, status: onu.status, rxPower: onu.lastRxPower, sampledAt };
    await this.telemetryEvents.add('onu-sample-ingested', { organizationId: dto.organizationId, ...payload, alarmId: alarm?.id });
    this.realtime.emitToOrganization(dto.organizationId, 'onu.status.updated', payload);
    if (alarm) this.realtime.emitToOrganization(dto.organizationId, 'alarm.opened', alarm);
    return { accepted: true, onu: payload, alarm };
  }

  rxHistoryForOnu(organizationId: string, onuId: string, limit = 288) {
    return this.rxHistory.find({
      where: { organizationId, onuId },
      order: { sampledAt: 'DESC' },
      take: Math.min(limit, 2000),
    });
  }

  private async raiseStatusAlarmIfNeeded(onu: Onu, previous: OnuOperationalStatus, current: OnuOperationalStatus) {
    if (previous === current || current === OnuOperationalStatus.Online) return null;

    const severity =
      current === OnuOperationalStatus.WireDown || current === OnuOperationalStatus.PowerOff
        ? AlarmSeverity.Critical
        : AlarmSeverity.Major;

    return this.alarms.open(onu.organizationId, {
      onuId: onu.id,
      severity,
      type: `onu.${current}`,
      title: `ONU ${current.replace('_', ' ')}`,
      description: `ONU ${onu.serialNumber} changed from ${previous} to ${current}.`,
      context: { serialNumber: onu.serialNumber, previousStatus: previous, currentStatus: current },
    });
  }
}
