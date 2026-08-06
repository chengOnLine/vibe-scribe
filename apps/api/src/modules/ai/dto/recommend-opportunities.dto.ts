import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator'

export class RecommendOpportunitiesDto {
  @IsOptional()
  @IsString()
  strategyId?: string

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number
}
