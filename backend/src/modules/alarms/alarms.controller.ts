import { Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AlarmStatus } from '../../common/enums';
import { RequestUser } from '../../common/interfaces/request-user.interface';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AlarmsService } from './alarms.service';

@ApiTags('alarms')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('alarms')
export class AlarmsController {
  constructor(private readonly alarms: AlarmsService) {}

  @Get()
  @ApiQuery({ name: 'status', enum: AlarmStatus, required: false })
  list(@CurrentUser() user: RequestUser, @Query('status') status?: AlarmStatus) {
    return this.alarms.list(user.organizationId, status);
  }

  @Patch(':id/acknowledge')
  acknowledge(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.alarms.acknowledge(user.organizationId, id);
  }

  @Patch(':id/resolve')
  resolve(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.alarms.resolve(user.organizationId, id);
  }
}
