import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator'
import { Type } from 'class-transformer'
import { CommonConfigStatus } from '@vibe-scribe/shared'
import { PlatformStyleDto } from './platform-style.dto'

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

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsString({ each: true })
  includeKeywords?: string[]

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsString({ each: true })
  excludeKeywords?: string[]

  @IsOptional()
  @IsIn(['loose', 'standard', 'strict'])
  relevanceMode?: 'loose' | 'standard' | 'strict'

  @IsOptional()
  @IsIn([CommonConfigStatus.Active, CommonConfigStatus.Disabled])
  status?: CommonConfigStatus

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayUnique((item: PlatformStyleDto) => item.platform)
  @ValidateNested({ each: true })
  @Type(() => PlatformStyleDto)
  platformStyles?: PlatformStyleDto[]
}
