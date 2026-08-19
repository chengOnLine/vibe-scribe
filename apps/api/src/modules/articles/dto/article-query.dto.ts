import { IsIn, IsOptional, IsString } from 'class-validator'
import { ArticleStatus } from '@vibe-scribe/shared'
import { PageQueryDto } from '../../../common/dto/page-query.dto'

export class ArticleQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(Object.values(ArticleStatus))
  status?: ArticleStatus

  @IsOptional()
  @IsIn(['today', '7d', '30d'])
  timeRange?: 'today' | '7d' | '30d'

  @IsOptional()
  @IsString()
  groupId?: string
}
