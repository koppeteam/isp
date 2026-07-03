import { IsEnum, IsIP, IsNumberString, IsObject, IsOptional, IsString } from 'class-validator';
import { OltVendor } from '../../../common/enums';

export class CreateOltDto {
  @IsString()
  name!: string;

  @IsEnum(OltVendor)
  vendor!: OltVendor;

  @IsString()
  model!: string;

  @IsIP()
  managementIp!: string;

  @IsOptional()
  @IsString()
  siteName?: string;

  @IsOptional()
  @IsNumberString()
  latitude?: string;

  @IsOptional()
  @IsNumberString()
  longitude?: string;

  @IsOptional()
  @IsObject()
  pollingProfile?: Record<string, unknown>;
}
