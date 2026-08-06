import { IsIn, IsOptional, IsString } from 'class-validator'
import { CommonConfigStatus } from '@vibe-scribe/shared'
import { PageQueryDto } from '../../../common/dto/page-query.dto'

export class ModelQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn([CommonConfigStatus.Active, CommonConfigStatus.Disabled])
  status?: CommonConfigStatus

  @IsOptional()
  @IsString()
  purpose?: string
}
