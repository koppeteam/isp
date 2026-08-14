import { Body, Controller, Get, Header, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RequestUser } from '../../common/interfaces/request-user.interface';
import { AgentAuthGuard } from '../telemetry/agent-auth.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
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
  async list(@CurrentUser() user: RequestUser | undefined) {
    const orgId = user?.organizationId ?? (await this.olts.bootstrapDetails())[0].olt.organizationId;
    return this.olts.list(orgId);
  }

  @Get('details')
  async details(@CurrentUser() user: RequestUser | undefined) {
    const orgId = user?.organizationId ?? (await this.olts.bootstrapDetails())[0].olt.organizationId;
    return this.olts.details(orgId);
  }

  @Get('bootstrap/details')
  // Dev-only unguarded endpoint to let UI fetch initial OLT details without login
  bootstrapDetails() {
    return this.olts.bootstrapDetails();
  }

  @Get('bootstrap/sync')
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
  @Header('Pragma', 'no-cache')
  @Header('Expires', '0')
  // Dev-only unguarded endpoint to perform a live sync using env OLT credentials
  bootstrapSync() {
    return this.olts.bootstrapSync();
  }

  @Get('bootstrap/fetchLastSuccessful')
  async fetchLastSuccessful(@CurrentUser() user: RequestUser | undefined) {
    const orgId = user?.organizationId ?? (await this.olts.bootstrapDetails())[0].olt.organizationId;
    const olt = (await this.olts.details(orgId))[0]?.olt;
    if (!olt?.id) {
      return [];
    }
    return this.olts.fetchLastSuccessful(orgId, olt.id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc)
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateOltDto) {
    return this.olts.create(user.organizationId, dto);
  }

  @Get(':oltId/pons')
  async pons(@CurrentUser() user: RequestUser | undefined, @Param('oltId') oltId: string) {
    const orgId = user?.organizationId ?? (await this.olts.bootstrapDetails())[0].olt.organizationId;
    return this.olts.listPons(orgId, oltId);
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
  async sync(@CurrentUser() user: RequestUser, @Param('oltId') oltId: string) {
    try {
      return await this.olts.sync(user.organizationId, oltId);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        status: 'error',
        code: 'OLT_SYNC_FAILED',
        message,
        organizationId: user.organizationId,
        oltId,
      };
    }
  }

  @Get(':oltId/configCommands')
  async configCommands(@CurrentUser() user: RequestUser | undefined, @Param('oltId') oltId: string) {
    const orgId = user?.organizationId ?? (await this.olts.bootstrapDetails())[0].olt.organizationId;
    return this.olts.configCommands(orgId, oltId);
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
  async detail(@CurrentUser() user: RequestUser | undefined, @Param('oltId') oltId: string) {
    const orgId = user?.organizationId ?? (await this.olts.bootstrapDetails())[0].olt.organizationId;
    return this.olts.detail(orgId, oltId);
  }
}
