import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestUser } from '../../common/interfaces/request-user.interface';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AgentAuthGuard } from '../telemetry/agent-auth.guard';
import { AgentRadiusSessionDto } from './dto/agent-radius-session.dto';
import { RadiusService } from './radius.service';

@ApiTags('radius')
@Controller('radius')
export class RadiusController {
  constructor(private readonly radius: RadiusService) {}

  @Get('users/:username/last-session')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  lastSession(@CurrentUser() user: RequestUser, @Param('username') username: string) {
    return this.radius.lastSession(user.organizationId, username);
  }

  @Post('agent/sessions')
  @UseGuards(AgentAuthGuard)
  createFromAgent(@Body() dto: AgentRadiusSessionDto) {
    return this.radius.create(dto.organizationId, dto);
  }
}
