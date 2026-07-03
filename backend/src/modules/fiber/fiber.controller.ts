import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RequestUser } from '../../common/interfaces/request-user.interface';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateFiberRouteDto } from './dto/create-fiber-route.dto';
import { CreateJointBoxDto } from './dto/create-joint-box.dto';
import { CreateSplitterDto } from './dto/create-splitter.dto';
import { FiberService } from './fiber.service';

@ApiTags('fiber')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('fiber')
export class FiberController {
  constructor(private readonly fiber: FiberService) {}

  @Get('topology')
  topology(@CurrentUser() user: RequestUser) {
    return this.fiber.topology(user.organizationId);
  }

  @Post('routes')
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc)
  createRoute(@CurrentUser() user: RequestUser, @Body() dto: CreateFiberRouteDto) {
    return this.fiber.createRoute(user.organizationId, dto);
  }

  @Post('splitters')
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc)
  createSplitter(@CurrentUser() user: RequestUser, @Body() dto: CreateSplitterDto) {
    return this.fiber.createSplitter(user.organizationId, dto);
  }

  @Post('joint-boxes')
  @Roles(UserRole.Owner, UserRole.Admin, UserRole.Noc, UserRole.FieldTech)
  createJointBox(@CurrentUser() user: RequestUser, @Body() dto: CreateJointBoxDto) {
    return this.fiber.createJointBox(user.organizationId, dto);
  }
}
