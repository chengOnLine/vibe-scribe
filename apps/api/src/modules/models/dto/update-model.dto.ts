import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator'
import { CommonConfigStatus, ModelProtocol, ModelPurpose } from '@vibe-scribe/shared'

export class UpdateModelDto {
  @IsOptional()
  @IsIn(Object.values(ModelProtocol))
  protocol?: ModelProtocol

  @IsOptional()
  @IsString()
  name?: string

  @IsOptional()
  @IsString()
  modelId?: string

  @IsOptional()
  @IsString()
  baseUrl?: string

  /** 为空表示不更新 API Key；传入新值则重新加密 */
  @IsOptional()
  @IsString()
  apiKey?: string

  @IsOptional()
  @IsIn([CommonConfigStatus.Active, CommonConfigStatus.Disabled])
  status?: CommonConfigStatus

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(Object.values(ModelPurpose), { each: true })
  purposes?: ModelPurpose[]

  @IsOptional()
  @IsString()
  description?: string

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(384000)
  maxTokens?: number
}
