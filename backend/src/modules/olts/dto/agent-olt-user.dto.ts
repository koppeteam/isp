import { IsDateString, IsEnum, IsObject, IsOptional, IsString, IsUUID } from 'class-validator';
import { OltEventType, OltUserStatus } from '../../../common/enums';

export class AgentOltUserDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  oltId!: string;

  @IsString()
  username!: string;

  @IsOptional()
  @IsString()
  privilege?: string;

  @IsOptional()
  @IsString()
  sourceAddress?: string;

  @IsEnum(OltUserStatus)
  status!: OltUserStatus;

  @IsOptional()
  @IsDateString()
  lastLoginAt?: string;

  @IsDateString()
  seenAt!: string;

  @IsOptional()
  @IsObject()
  raw?: Record<string, unknown>;
}

export class AgentOltEventDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  oltId!: string;

  @IsEnum(OltEventType)
  type!: OltEventType;

  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  message?: string;

  @IsDateString()
  happenedAt!: string;

  @IsOptional()
  @IsObject()
  context?: Record<string, unknown>;
}
