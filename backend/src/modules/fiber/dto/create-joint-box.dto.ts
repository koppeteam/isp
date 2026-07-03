import { IsBoolean, IsNumberString, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateJointBoxDto {
  @IsOptional()
  @IsUUID()
  routeId?: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsBoolean()
  hasLoop?: boolean;

  @IsNumberString()
  latitude!: string;

  @IsNumberString()
  longitude!: string;
}
