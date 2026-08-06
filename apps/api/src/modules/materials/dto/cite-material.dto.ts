import { IsOptional, IsString } from 'class-validator'

export class CiteMaterialDto {
  /** 为空时后端创建新文章 */
  @IsOptional()
  @IsString()
  articleId?: string
}
