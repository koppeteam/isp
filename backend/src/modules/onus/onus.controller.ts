import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OnuOperationalStatus } from '../../common/enums';
import { RequestUser } from '../../common/interfaces/request-user.interface';
import { CreateCpeDeviceDto } from './dto/create-cpe-device.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { CreateCrmConnectionDto } from './dto/create-crm-connection.dto';
import { CreateOnuDto } from './dto/create-onu.dto';
import { CreateTopologyDeviceDto, LinkCustomerOnuDto, SyncOnuTopologyDto, UpdateTopologyDeviceDto } from './dto/topology-device.dto';
import { OnusService } from './onus.service';

@ApiTags('onus')
@ApiBearerAuth()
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

  @Get('onuDetails')
  onuDetails(@CurrentUser() user: RequestUser) {
    return this.onus.onuDetails(user.organizationId);
  }

  @Post('onus')
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateOnuDto) {
    return this.onus.create(user.organizationId, dto);
  }

  @Get('customers')
  customers(@CurrentUser() user: RequestUser) {
    return this.onus.customersOnMap(user.organizationId);
  }

  @Get('customers/map')
  customersOnMap(@CurrentUser() user: RequestUser) {
    return this.onus.customersOnMap(user.organizationId);
  }

  @Post('customers')
  createCustomer(@CurrentUser() user: RequestUser, @Body() dto: CreateCustomerDto) {
    return this.onus.createCustomer(user.organizationId, dto);
  }

  @Post('customers/:customerId/link-onu')
  linkCustomerToSerial(@CurrentUser() user: RequestUser, @Param('customerId') customerId: string, @Body() dto: LinkCustomerOnuDto) {
    return this.onus.linkCustomerToSerial(user.organizationId, customerId, dto.serialNumber);
  }

  @Get('map/default-view')
  getDefaultMapView(@CurrentUser() user: RequestUser) {
    return this.onus.getDefaultMapView(user.organizationId);
  }

  @Patch('map/default-view')
  setDefaultMapView(@CurrentUser() user: RequestUser, @Body() dto: { lat: number; lng: number; zoom: number; mapView?: 'satellite' | 'light' }) {
    return this.onus.saveDefaultMapView(user.organizationId, dto);
  }

  @Get('topology/devices')
  topologyDevices(@CurrentUser() user: RequestUser) {
    return this.onus.listTopologyDevices(user.organizationId);
  }

  @Post('topology/devices')
  createTopologyDevice(@CurrentUser() user: RequestUser, @Body() dto: CreateTopologyDeviceDto) {
    return this.onus.createTopologyDevice(user.organizationId, dto);
  }

  @Post('topology/onu-sync')
  syncOnuTopology(@CurrentUser() user: RequestUser, @Body() dto: SyncOnuTopologyDto) {
    return this.onus.syncOnuTopology(user.organizationId, dto.response);
  }

  @Patch('topology/devices/:id')
  updateTopologyDevice(@CurrentUser() user: RequestUser, @Param('id') id: string, @Body() dto: UpdateTopologyDeviceDto) {
    return this.onus.updateTopologyDevice(user.organizationId, id, dto);
  }

  @Delete('topology/devices/:id')
  removeTopologyDevice(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.onus.removeTopologyDevice(user.organizationId, id);
  }

  @Get('crm/connections')
  crmConnections(@CurrentUser() user: RequestUser) {
    return this.onus.listConnections(user.organizationId);
  }

  @Post('crm/connections')
  createCrmConnection(@CurrentUser() user: RequestUser, @Body() dto: CreateCrmConnectionDto) {
    return this.onus.createConnection(user.organizationId, dto);
  }

  @Get('crm/connections/:onuId')
  crmConnectionDetail(@CurrentUser() user: RequestUser, @Param('onuId') onuId: string) {
    return this.onus.connectionDetail(user.organizationId, onuId);
  }

  @Post('crm/connections/:onuId/customer')
  createCustomerForOnu(@CurrentUser() user: RequestUser, @Param('onuId') onuId: string, @Body() dto: CreateCustomerDto) {
    return this.onus.assignCustomerToOnu(user.organizationId, onuId, dto);
  }

  @Post('crm/connections/:onuId/devices')
  assignDeviceToOnu(@CurrentUser() user: RequestUser, @Param('onuId') onuId: string, @Body() dto: CreateCpeDeviceDto) {
    return this.onus.assignDeviceToOnu(user.organizationId, onuId, dto);
  }
}
