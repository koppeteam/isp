import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Allow, IsEnum, IsNumber, IsObject, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { TopologyDeviceType } from '../../../common/enums';

export class CreateTopologyDeviceDto {
  @ApiProperty({ enum: TopologyDeviceType })
  @IsEnum(TopologyDeviceType)
  type!: TopologyDeviceType;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  customerId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  serialNumber?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  model?: string;

  @ApiProperty()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export class UpdateTopologyDeviceDto extends PartialType(CreateTopologyDeviceDto) {}

export class LinkCustomerOnuDto {
  @ApiProperty()
  @IsString()
  serialNumber!: string;
}

export class SyncOnuTopologyDto {
  @ApiProperty()
  @Allow()
  response!: unknown;
}
