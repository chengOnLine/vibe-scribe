import {
  IsBoolean,
  IsObject,
  IsOptional,
  Matches,
} from 'class-validator'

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
  params?: Record<string, unknown>
}
