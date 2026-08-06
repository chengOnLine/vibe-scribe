import { ArrayUnique, IsArray, IsOptional, IsString } from 'class-validator'

export class CollectHotspotsDto {
  /** 指定采集的信源 ID，为空则采集全部启用信源 */
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  sourceIds?: string[]

  /** 可选关键词过滤 */
  @IsOptional()
  @IsString()
  keyword?: string
}
