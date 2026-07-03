import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { OnuOperationalStatus, UserRole } from '../../common/enums';
import { RequestUser } from '../../common/interfaces/request-user.interface';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateCpeDeviceDto } from './dto/create-cpe-device.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { CreateCrmConnectionDto } from './dto/create-crm-connection.dto';
import { CreateOnuDto } from './dto/create-onu.dto';
import { OnusService } from './onus.service';

@ApiTags('onus')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class OnusController {
  constructor(private readonly onus: OnusService) {}

  @Get('onus')
  @ApiQuery({ name: 'status', enum: OnuOperationalStatus, required: false })
  list(@CurrentUser() user: RequestUser, @Query('status') status?: OnuOperationalStatus) {
    return this.onus.list(user.organizationId, status);
  }

  @Get('onus/summary')
  summary(@CurrentUser() user: RequestUser) {
    return this.onus.statusSummary(user.organizationId);
  }

  @Post('onus')
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc)
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateOnuDto) {
    return this.onus.create(user.organizationId, dto);
  }

  @Get('customers/map')
  customersOnMap(@CurrentUser() user: RequestUser) {
    return this.onus.customersOnMap(user.organizationId);
  }

  @Post('customers')
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc)
  createCustomer(@CurrentUser() user: RequestUser, @Body() dto: CreateCustomerDto) {
    return this.onus.createCustomer(user.organizationId, dto);
  }

  @Get('crm/connections')
  crmConnections(@CurrentUser() user: RequestUser) {
    return this.onus.listConnections(user.organizationId);
  }

  @Post('crm/connections')
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc)
  createCrmConnection(@CurrentUser() user: RequestUser, @Body() dto: CreateCrmConnectionDto) {
    return this.onus.createConnection(user.organizationId, dto);
  }

  @Get('crm/connections/:onuId')
  crmConnectionDetail(@CurrentUser() user: RequestUser, @Param('onuId') onuId: string) {
    return this.onus.connectionDetail(user.organizationId, onuId);
  }

  @Post('crm/connections/:onuId/customer')
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc)
  createCustomerForOnu(@CurrentUser() user: RequestUser, @Param('onuId') onuId: string, @Body() dto: CreateCustomerDto) {
    return this.onus.assignCustomerToOnu(user.organizationId, onuId, dto);
  }

  @Post('crm/connections/:onuId/devices')
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc, UserRole.FieldTech)
  assignDeviceToOnu(@CurrentUser() user: RequestUser, @Param('onuId') onuId: string, @Body() dto: CreateCpeDeviceDto) {
    return this.onus.assignDeviceToOnu(user.organizationId, onuId, dto);
  }
}
