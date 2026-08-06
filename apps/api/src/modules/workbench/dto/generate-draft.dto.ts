import { IsOptional, IsString } from 'class-validator'

export class GenerateDraftDto {
  @IsOptional()
  @IsString()
  styleId?: string

  @IsOptional()
  @IsString()
  strategyId?: string

  @IsOptional()
  @IsString()
  modelId?: string

  @IsOptional()
  @IsString()
  instruction?: string
}
