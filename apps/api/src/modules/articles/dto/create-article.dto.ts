import { ArrayUnique, IsArray, IsOptional, IsString } from 'class-validator'

/** 新建文章：标题/话题/角度/摘要/标签 至少一个不为空 */
export class CreateArticleDto {
  @IsOptional()
  @IsString()
  title?: string

  @IsOptional()
  @IsString()
  topic?: string

  @IsOptional()
  @IsString()
  angle?: string

  @IsOptional()
  @IsString()
  summary?: string

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  tags?: string[]

  @IsOptional()
  @IsString()
  strategyId?: string

  @IsOptional()
  @IsString()
  styleId?: string
}
