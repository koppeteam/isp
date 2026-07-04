import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RequestUser } from '../../common/interfaces/request-user.interface';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AgentAuthGuard } from '../telemetry/agent-auth.guard';
import { AgentOltEventDto, AgentOltUserDto } from './dto/agent-olt-user.dto';
import { CreateOltCredentialDto } from './dto/create-olt-credential.dto';
import { CreateOltDto } from './dto/create-olt.dto';
import { CreatePonDto } from './dto/create-pon.dto';
import { OltsService } from './olts.service';

@ApiTags('olts')
@ApiBearerAuth()
@Controller('olts')
export class OltsController {
  constructor(private readonly olts: OltsService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  list(@CurrentUser() user: RequestUser) {
    return this.olts.list(user.organizationId);
  }

  @Get('details')
  @UseGuards(JwtAuthGuard)
  details(@CurrentUser() user: RequestUser) {
    return this.olts.details(user.organizationId);
  }

  @Get('bootstrap/details')
  // Dev-only unguarded endpoint to let UI fetch initial OLT details without login
  bootstrapDetails() {
    return this.olts.bootstrapDetails();
  }

  @Get('bootstrap/sync')
  // Dev-only unguarded endpoint to perform a live sync using env OLT credentials
  bootstrapSync() {
    return this.olts.bootstrapSync();
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc)
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateOltDto) {
    return this.olts.create(user.organizationId, dto);
  }

  @Get(':oltId/pons')
  @UseGuards(JwtAuthGuard)
  pons(@CurrentUser() user: RequestUser, @Param('oltId') oltId: string) {
    return this.olts.listPons(user.organizationId, oltId);
  }

  @Post(':oltId/pons')
  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc)
  createPon(@CurrentUser() user: RequestUser, @Param('oltId') oltId: string, @Body() dto: CreatePonDto) {
    return this.olts.createPon(user.organizationId, oltId, dto);
  }

  @Post(':oltId/credentials')
  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc)
  addCredential(@CurrentUser() user: RequestUser, @Param('oltId') oltId: string, @Body() dto: CreateOltCredentialDto) {
    return this.olts.addCredential(user.organizationId, oltId, dto);
  }

  @Post(':oltId/sync')
  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc)
  sync(@CurrentUser() user: RequestUser, @Param('oltId') oltId: string) {
    return this.olts.sync(user.organizationId, oltId);
  }

  @Post('agent/users')
  @UseGuards(AgentAuthGuard)
  upsertOltUser(@Body() dto: AgentOltUserDto) {
    return this.olts.upsertOltUser(dto);
  }

  @Post('agent/events')
  @UseGuards(AgentAuthGuard)
  recordOltEvent(@Body() dto: AgentOltEventDto) {
    return this.olts.recordEvent(dto);
  }

  @Get('agent/configs/:organizationId')
  @UseGuards(AgentAuthGuard)
  agentConfigs(@Param('organizationId') organizationId: string) {
    return this.olts.agentConfigs(organizationId);
  }

  @Get(':oltId')
  @UseGuards(JwtAuthGuard)
  detail(@CurrentUser() user: RequestUser, @Param('oltId') oltId: string) {
    return this.olts.detail(user.organizationId, oltId);
  }
}
