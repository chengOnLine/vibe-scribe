import { IsArray, IsInt, IsOptional, IsString, Max, Min } from 'class-validator'

export class RefreshRecommendationsDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  strategyIds?: string[]

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number
}
