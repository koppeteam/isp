import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeaders, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestUser } from '../../common/interfaces/request-user.interface';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AgentAuthGuard } from './agent-auth.guard';
import { AgentOnuSampleDto } from './dto/agent-onu-sample.dto';
import { TelemetryService } from './telemetry.service';

@ApiTags('telemetry')
@Controller('telemetry')
export class TelemetryController {
  constructor(private readonly telemetry: TelemetryService) {}

  @Post('agent/onu-samples')
  @UseGuards(AgentAuthGuard)
  @ApiHeaders([{ name: 'x-agent-secret', required: true }])
  ingest(@Body() dto: AgentOnuSampleDto) {
    return this.telemetry.ingestOnuSample(dto);
  }

  @Get('onus/:onuId/rx-history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  rxHistory(@CurrentUser() user: RequestUser, @Param('onuId') onuId: string, @Query('limit') limit?: string) {
    return this.telemetry.rxHistoryForOnu(user.organizationId, onuId, limit ? Number(limit) : undefined);
  }
}
