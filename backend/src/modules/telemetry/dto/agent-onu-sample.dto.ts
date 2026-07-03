import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsNumber, IsObject, IsOptional, IsString, IsUUID } from 'class-validator';
import { OnuOperationalStatus } from '../../../common/enums';

export class AgentOnuSampleDto {
  @IsUUID()
  organizationId!: string;

  @IsString()
  serialNumber!: string;

  @IsEnum(OnuOperationalStatus)
  status!: OnuOperationalStatus;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  rxPower?: number;

  @IsDateString()
  sampledAt!: string;

  @IsOptional()
  @IsObject()
  raw?: Record<string, unknown>;
}
