import { IsNumberString, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateSplitterDto {
  @IsOptional()
  @IsUUID()
  routeId?: string;

  @IsString()
  name!: string;

  @IsString()
  ratio!: string;

  @IsNumberString()
  latitude!: string;

  @IsNumberString()
  longitude!: string;
}
