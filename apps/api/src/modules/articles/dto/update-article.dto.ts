import { ArrayUnique, IsArray, IsOptional, IsString } from 'class-validator'

export class UpdateArticleDto {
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
  @IsString()
  body?: string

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
