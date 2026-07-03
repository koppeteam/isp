import { IsNumberString, IsOptional, IsString } from 'class-validator';

export class CreateCustomerDto {
  @IsString()
  accountNo!: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsNumberString()
  latitude?: string;

  @IsOptional()
  @IsNumberString()
  longitude?: string;
}
