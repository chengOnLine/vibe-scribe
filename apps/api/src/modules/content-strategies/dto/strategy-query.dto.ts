import { IsIn, IsOptional, IsString } from 'class-validator'
import { CommonConfigStatus } from '@vibe-scribe/shared'
import { PageQueryDto } from '../../../common/dto/page-query.dto'

export class StrategyQueryDto extends PageQueryDto {
  @IsOptional()
  @IsString()
  @IsIn([CommonConfigStatus.Active, CommonConfigStatus.Disabled])
  status?: CommonConfigStatus
}
