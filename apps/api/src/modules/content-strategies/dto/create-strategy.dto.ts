import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator'
import { CommonConfigStatus } from '@vibe-scribe/shared'

export class CreateStrategyDto {
  @IsString()
  @IsNotEmpty({ message: '策略名称不能为空' })
  name!: string

  @IsOptional()
  @IsString()
  industry?: string

  @IsOptional()
  @IsString()
  description?: string

  @IsString()
  @IsNotEmpty({ message: '目标人群不能为空' })
  audience!: string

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
