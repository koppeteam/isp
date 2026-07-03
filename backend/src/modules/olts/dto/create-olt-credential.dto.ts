import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { OltAccessProtocol } from '../../../common/enums';

export class CreateOltCredentialDto {
  @IsString()
  label!: string;

  @IsEnum(OltAccessProtocol)
  protocol!: OltAccessProtocol;

  @IsOptional()
  @IsInt()
  @Min(1)
  port?: number;

  @IsString()
  username!: string;

  @IsString()
  password!: string;

  @IsOptional()
  @IsString()
  enablePassword?: string;
}
