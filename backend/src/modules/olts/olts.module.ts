import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AgentAuthGuard } from '../telemetry/agent-auth.guard';
import { Olt } from './olt.entity';
import { OltCredential } from './olt-credential.entity';
import { OltEvent } from './olt-event.entity';
import { OltUser } from './olt-user.entity';
import { OltsController } from './olts.controller';
import { OltsService } from './olts.service';
import { Pon } from './pon.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Olt, Pon, OltCredential, OltUser, OltEvent])],
  controllers: [OltsController],
  providers: [OltsService, AgentAuthGuard],
  exports: [OltsService, TypeOrmModule],
})
export class OltsModule {}
