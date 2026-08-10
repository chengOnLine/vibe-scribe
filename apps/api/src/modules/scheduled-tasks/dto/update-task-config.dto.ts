import { Type } from 'class-transformer'
import {
  IsArray,
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator'

/** 采集类任务的参数（sourceIds / keyword / skipEnrich） */
export class CollectTaskParamsDto {
  /** 采集的信源 ID，空数组/缺省 = 全部启用信源 */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sourceIds?: string[]

  /** 关键词过滤（标题包含） */
  @IsOptional()
  @IsString()
  keyword?: string

  /** 跳过 AI 富化（定时模式建议开启，零 AI 开销） */
  @IsOptional()
  @IsBoolean()
  skipEnrich?: boolean
}

/** 更新定时任务配置（cron / 开关 / 参数），缺省字段保留原值 */
export class UpdateTaskConfigDto {
  /** cron 表达式（5 段空格分隔） */
  @IsOptional()
  @Matches(/^(\S+\s+){4}\S+$/, { message: 'cron 表达式格式不正确' })
  cron?: string

  /** 是否启用 */
  @IsOptional()
  @IsBoolean()
  enabled?: boolean

  /** 任务参数对象 */
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CollectTaskParamsDto)
  params?: CollectTaskParamsDto
}
