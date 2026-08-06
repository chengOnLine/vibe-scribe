import {
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator'

export class CreateMediaPackDto {
  @IsString()
  @IsNotEmpty({ message: '媒体包标题不能为空' })
  title!: string

  @IsOptional()
  @IsString()
  description?: string

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  keywords?: string[]

  /** 至少 1 个已上传文件 ID */
  @IsArray()
  @IsNotEmpty({ message: '媒体包至少需要 1 个文件' })
  @IsString({ each: true })
  mediaFileIds!: string[]
}
