import { IsIn, IsOptional, IsString } from 'class-validator'
import { CommonConfigStatus } from '@vibe-scribe/shared'

export class UpdateStrategyDto {
  @IsOptional()
  @IsString()
  name?: string

  @IsOptional()
  @IsString()
  industry?: string

  @IsOptional()
  @IsString()
  description?: string

  @IsOptional()
  @IsString()
  audience?: string

  @IsOptional()
  @IsString()
  businessGoal?: string

  @IsOptional()
  @IsString()
  painPoints?: string

  @IsOptional()
  @IsString()
  angles?: string

  @IsOptional()
  @IsString()
  tone?: string

  @IsOptional()
  @IsIn([CommonConfigStatus.Active, CommonConfigStatus.Disabled])
  status?: CommonConfigStatus
}
