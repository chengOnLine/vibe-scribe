import { ArrayUnique, IsArray, IsOptional, IsString } from 'class-validator'

export class CiteHotspotsDto {
  @IsArray()
  @IsString({ each: true })
  @ArrayUnique()
  hotspotIds!: string[]

  /** 为空时后端创建新文章 */
  @IsOptional()
  @IsString()
  articleId?: string
}
