import { Type } from 'class-transformer';
import { IsArray, IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { CreateCpeDeviceDto } from './create-cpe-device.dto';
import { CreateCustomerDto } from './create-customer.dto';
import { CreateOnuDto } from './create-onu.dto';

export class CreateCrmConnectionDto {
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateCustomerDto)
  customer?: CreateCustomerDto;

  @IsOptional()
  @IsUUID()
  onuId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateOnuDto)
  onu?: CreateOnuDto;

  @IsOptional()
  @IsUUID()
  splitterId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateCpeDeviceDto)
  router?: CreateCpeDeviceDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateCpeDeviceDto)
  devices?: CreateCpeDeviceDto[];
}
