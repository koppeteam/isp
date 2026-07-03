import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AgentAuthGuard } from '../telemetry/agent-auth.guard';
import { RadiusController } from './radius.controller';
import { RadiusSession } from './radius-session.entity';
import { RadiusService } from './radius.service';

@Module({
  imports: [TypeOrmModule.forFeature([RadiusSession])],
  controllers: [RadiusController],
  providers: [RadiusService, AgentAuthGuard],
})
export class RadiusModule {}
