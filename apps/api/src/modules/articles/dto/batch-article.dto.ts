import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsString,
} from 'class-validator'

/** 批量删除文章 */
export class BatchDeleteDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  ids: string[]
}

/** 批量设置文章归属分组：ids 必填，groupIds 可为空数组（清空归属） */
export class BatchSetGroupsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  ids: string[]

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  groupIds: string[]
}
