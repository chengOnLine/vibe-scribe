import { IsIn, IsOptional, IsString } from 'class-validator'
import { StyleStatus } from '@vibe-scribe/shared'
import { PageQueryDto } from '../../../common/dto/page-query.dto'

export class StyleQueryDto extends PageQueryDto {
  @IsOptional()
  @IsString()
  @IsIn([StyleStatus.Draft, StyleStatus.Active, StyleStatus.Disabled, StyleStatus.Archived])
  status?: StyleStatus
}
