import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class CreatePonDto {
  @IsInt()
  @Min(0)
  slot!: number;

  @IsInt()
  @Min(0)
  port!: number;

  @IsOptional()
  @IsString()
  label?: string;
}
