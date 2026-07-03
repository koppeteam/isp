import { IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateOnuDto {
  @IsUUID()
  ponId!: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsString()
  serialNumber!: string;

  @IsOptional()
  @IsString()
  onuIndex?: string;
}
