import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator'
import { CommonConfigStatus, ModelProtocol, ModelPurpose } from '@vibe-scribe/shared'

export class CreateModelDto {
  @IsString()
  @IsNotEmpty({ message: '协议不能为空' })
  @IsIn(Object.values(ModelProtocol))
  protocol!: ModelProtocol

  @IsString()
  @IsNotEmpty({ message: '模型名称不能为空' })
  name!: string

  @IsString()
  @IsNotEmpty({ message: '模型 ID 不能为空' })
  modelId!: string

  @IsString()
  @IsNotEmpty({ message: 'Base URL 不能为空' })
  baseUrl!: string

  /** 明文 API Key，服务端加密存储，不返回明文 */
  @IsString()
  @IsNotEmpty({ message: 'API Key 不能为空' })
  apiKey!: string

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
