import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlarmsModule } from '../alarms/alarms.module';
import { Onu } from '../onus/onu.entity';
import { RealtimeModule } from '../realtime/realtime.module';
import { OnuHistory } from './onu-history.entity';
import { RxHistory } from './rx-history.entity';
import { TelemetryController } from './telemetry.controller';
import { TelemetryEventsProcessor } from './telemetry-events.processor';
import { TelemetryService } from './telemetry.service';
import { AgentAuthGuard } from './agent-auth.guard';

@Module({
  imports: [
    BullModule.registerQueue({ name: 'telemetry-events' }),
    TypeOrmModule.forFeature([Onu, OnuHistory, RxHistory]),
    AlarmsModule,
    RealtimeModule,
  ],
  controllers: [TelemetryController],
  providers: [TelemetryService, TelemetryEventsProcessor, AgentAuthGuard],
})
export class TelemetryModule {}
