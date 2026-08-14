import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Onu } from '../onus/onu.entity';
import { OnuSyncSnapshot } from '../onus/onu-sync-snapshot.entity';
import { Organization } from '../organizations/organization.entity';
import { AgentAuthGuard } from '../telemetry/agent-auth.guard';
import { OnuHistory } from '../telemetry/onu-history.entity';
import { RxHistory } from '../telemetry/rx-history.entity';
import { Olt } from './olt.entity';
import { OltCredential } from './olt-credential.entity';
import { OltEvent } from './olt-event.entity';
import { OltUser } from './olt-user.entity';
import { OltsController } from './olts.controller';
import { OltsService } from './olts.service';
import { PollingService } from './polling.service';
import { PollQueueService } from './poll-queue.service';
import { PollQueueProcessor } from './poll-queue.processor';
import { Pon } from './pon.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Olt, Pon, OltCredential, OltUser, OltEvent, Onu, OnuHistory, RxHistory, Organization, OnuSyncSnapshot]),
    BullModule.registerQueue({ name: 'olt-poll' }),
  ],
  controllers: [OltsController],
  providers: [OltsService, AgentAuthGuard, PollingService, PollQueueService, PollQueueProcessor],
  exports: [OltsService, TypeOrmModule, PollingService, PollQueueService],
})
export class OltsModule {}
