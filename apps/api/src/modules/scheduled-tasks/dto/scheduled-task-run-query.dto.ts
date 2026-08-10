import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator'

/** 运行历史查询：按任务过滤 + 条数限制 */
export class ScheduledTaskRunQueryDto {
  @IsOptional()
  @IsString()
  taskKey?: string

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number
}
