import { IsDateString, IsObject, IsOptional, IsString } from 'class-validator';

export class CreateRadiusSessionDto {
  @IsString()
  username!: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  framedIp?: string;

  @IsOptional()
  @IsString()
  nasIp?: string;

  @IsDateString()
  startedAt!: string;

  @IsOptional()
  @IsDateString()
  stoppedAt?: string;

  @IsOptional()
  @IsObject()
  raw?: Record<string, unknown>;
}
