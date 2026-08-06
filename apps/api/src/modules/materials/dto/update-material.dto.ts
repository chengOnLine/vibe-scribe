import {
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
} from 'class-validator'

/** 编辑素材：字段按素材类型生效，全部可选 */
export class UpdateMaterialDto {
  @IsOptional()
  @IsString()
  title?: string

  @IsOptional()
  @IsString()
  description?: string

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  keywords?: string[]

  /** 文章素材字段 */
  @IsOptional()
  @IsString()
  aiSummary?: string

  @IsOptional()
  @IsString()
  body?: string

  @IsOptional()
  @IsString()
  myThought?: string

  /** 媒体包字段：整体替换包内文件 */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  mediaFileIds?: string[]
}
