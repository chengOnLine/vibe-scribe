import { IsIn, IsOptional, IsString } from 'class-validator'
import { MaterialSourceType, MaterialStatus, MaterialType } from '@vibe-scribe/shared'
import { PageQueryDto } from '../../../common/dto/page-query.dto'

export class MaterialQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn([MaterialType.Article, MaterialType.MediaPack])
  type?: MaterialType

  @IsOptional()
  @IsIn([MaterialStatus.Active, MaterialStatus.Disabled, MaterialStatus.Archived])
  status?: MaterialStatus

  @IsOptional()
  @IsIn([MaterialSourceType.ManualUpload, MaterialSourceType.HotspotRadar])
  source?: MaterialSourceType

  @IsOptional()
  @IsIn(['today', '7d', '30d'])
  timeRange?: 'today' | '7d' | '30d'
}
