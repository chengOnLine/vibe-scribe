import { IsIn, IsOptional, IsString } from 'class-validator'
import { CommonConfigStatus, SourceReliability, SourceType } from '@vibe-scribe/shared'

export class UpdateSourceDto {
  @IsOptional()
  @IsString()
  name?: string

  @IsOptional()
  @IsIn([CommonConfigStatus.Active, CommonConfigStatus.Disabled])
  status?: CommonConfigStatus

  @IsOptional()
  @IsIn(Object.values(SourceType))
  type?: SourceType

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
