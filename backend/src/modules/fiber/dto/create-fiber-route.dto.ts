import { IsNumberString, IsObject, IsOptional, IsString } from 'class-validator';

export class CreateFiberRouteDto {
  @IsString()
  name!: string;

  @IsObject()
  geoJson!: Record<string, unknown>;

  @IsOptional()
  @IsNumberString()
  lengthMeters?: string;
}
