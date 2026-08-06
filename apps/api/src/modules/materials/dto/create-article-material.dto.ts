import {
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator'

export class CreateArticleMaterialDto {
  @IsString()
  @IsNotEmpty({ message: '素材标题不能为空' })
  title!: string

  @IsString()
  @IsNotEmpty({ message: '正文不能为空' })
  body!: string

  @IsOptional()
  @IsString()
  description?: string

  @IsOptional()
  @IsString()
  aiSummary?: string

  @IsOptional()
  @IsString()
  myThought?: string

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  keywords?: string[]
}
