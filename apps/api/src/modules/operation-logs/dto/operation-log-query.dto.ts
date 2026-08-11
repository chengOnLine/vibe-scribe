import { IsIn, IsOptional, IsString } from 'class-validator'
import { OperationActorType, OperationResult } from '@vibe-scribe/shared'
import { PageQueryDto } from '../../../common/dto/page-query.dto'

/** 操作日志列表查询参数 */
export class OperationLogQueryDto extends PageQueryDto {
  @IsOptional()
  @IsString()
  module?: string

  @IsOptional()
  @IsString()
  action?: string

  @IsOptional()
  @IsIn([OperationResult.Success, OperationResult.Failed, OperationResult.PartialSuccess])
  result?: OperationResult

  @IsOptional()
  @IsIn([
    OperationActorType.User,
    OperationActorType.System,
    OperationActorType.Ai,
    OperationActorType.ScheduledTask,
  ])
  actorType?: OperationActorType

  @IsOptional()
  @IsString()
  targetType?: string

  @IsOptional()
  @IsString()
  targetId?: string

  @IsOptional()
  @IsString()
  dateFrom?: string

  @IsOptional()
  @IsString()
  dateTo?: string
}
