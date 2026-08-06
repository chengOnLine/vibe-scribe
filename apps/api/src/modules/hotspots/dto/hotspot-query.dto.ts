import { IsIn, IsOptional, IsString } from 'class-validator'
import { PageQueryDto } from '../../../common/dto/page-query.dto'

export class HotspotQueryDto extends PageQueryDto {
  @IsOptional()
  @IsString()
  sourceId?: string

  @IsOptional()
  @IsIn(['today', '3d', '7d'])
  timeRange?: 'today' | '3d' | '7d'

  @IsOptional()
  @IsIn(['heat_desc', 'latest'])
  sort?: 'heat_desc' | 'latest'
}
