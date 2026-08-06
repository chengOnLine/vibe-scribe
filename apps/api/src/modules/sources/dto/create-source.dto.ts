import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator'
import { CommonConfigStatus, SourceReliability, SourceType } from '@vibe-scribe/shared'

export class CreateSourceDto {
  @IsString()
  @IsNotEmpty({ message: '信源名称不能为空' })
  name!: string

  @IsString()
  @IsNotEmpty({ message: '信源状态不能为空' })
  @IsIn([CommonConfigStatus.Active, CommonConfigStatus.Disabled])
  status!: CommonConfigStatus

  @IsString()
  @IsNotEmpty({ message: '信源类型不能为空' })
  @IsIn(Object.values(SourceType))
  type!: SourceType

  @IsOptional()
  @IsString()
  url?: string

  @IsOptional()
  @IsIn([SourceReliability.High, SourceReliability.Medium, SourceReliability.Low])
  reliability?: SourceReliability

  @IsOptional()
  @IsString()
  description?: string
}
