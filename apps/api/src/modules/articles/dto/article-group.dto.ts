import { ArrayUnique, IsArray, IsOptional, IsString, Length, MaxLength } from 'class-validator'

/** 创建分组：name 必填 ≤64，color 可选 ≤16 */
export class CreateArticleGroupDto {
  @IsString()
  @Length(1, 64)
  name: string

  @IsOptional()
  @IsString()
  @MaxLength(16)
  color?: string
}

/** 更新分组：name/color 至少传一个（service 层校验） */
export class UpdateArticleGroupDto {
  @IsOptional()
  @IsString()
  @Length(1, 64)
  name?: string

  @IsOptional()
  @IsString()
  @MaxLength(16)
  color?: string
}

/** 整体设置文章归属：groupIds 可空数组（清空归属） */
export class SetArticleGroupsDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  groupIds: string[]
}
