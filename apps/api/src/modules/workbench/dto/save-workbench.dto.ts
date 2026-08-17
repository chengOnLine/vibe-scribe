import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
} from 'class-validator'
import { ArticleStatus } from '@vibe-scribe/shared'

export class SaveWorkbenchDto {
  @IsOptional()
  @IsString()
  title?: string

  @IsOptional()
  @IsString()
  body?: string

  @IsOptional()
  @IsString()
  summary?: string

  @IsOptional()
  @IsString()
  styleId?: string | null

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  tags?: string[]

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  coverImageIds?: string[]

  /** 显式指定目标状态（如归档由独立接口处理） */
  @IsOptional()
  @IsIn(Object.values(ArticleStatus))
  status?: ArticleStatus
}
