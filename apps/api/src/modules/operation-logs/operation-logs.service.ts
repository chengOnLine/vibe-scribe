import { Injectable, Logger, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import {
  OperationActorType,
  OperationResult,
  OPERATION_ACTOR_TYPE_LABELS,
  OPERATION_RESULT_LABELS,
} from '@vibe-scribe/shared'
import type {
  OperationLogDetail,
  OperationLogFacets,
  OperationLogListItem,
  OperationLogQuery,
} from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { sanitizeOperationLogValue } from './operation-log-sanitizer'
import { OperationContextService } from './operation-context.service'

/** 写入操作日志的入参（业务模块在 Task 5 中调用） */
export interface RecordOperationLogInput {
  actorType: OperationActorType
  actorId?: string | null
  actorName?: string | null
  module: string
  action: string
  result?: OperationResult
  targetType?: string | null
  targetId?: string | null
  targetTitle?: string | null
  summary: string
  detail?: unknown
  diff?: unknown
  metadata?: unknown
  requestId?: string | null
  correlationId?: string | null
  traceId?: string | null
  taskRunId?: string | null
  method?: string | null
  path?: string | null
  ip?: string | null
  userAgent?: string | null
  durationMs?: number | null
  errorCode?: string | null
  errorMessage?: string | null
}

type OperationLogRecord = Prisma.OperationLogGetPayload<{}>

/** 日志归属模块静态目录（前端展示中文标签） */
const OPERATION_LOG_MODULES = [
  { value: 'dashboard', label: '首页' },
  { value: 'hotspots', label: '热点雷达' },
  { value: 'materials', label: '素材库' },
  { value: 'articles', label: '文章' },
  { value: 'workbench', label: '创作工作台' },
  { value: 'content_strategies', label: '内容策略' },
  { value: 'styles', label: '写作风格' },
  { value: 'sources', label: '信源管理' },
  { value: 'models', label: '模型配置' },
  { value: 'scheduled_tasks', label: '定时任务' },
  { value: 'ai', label: 'AI 调用' },
  { value: 'files', label: '文件' },
]

/** 动作静态目录：module 仅标注动作专属模块，通用 CRUD 动作不标 */
const OPERATION_LOG_ACTIONS = [
  { value: 'create', label: '创建' },
  { value: 'update', label: '更新' },
  { value: 'delete', label: '删除' },
  { value: 'archive', label: '归档' },
  { value: 'restore', label: '恢复' },
  { value: 'enable', label: '启用' },
  { value: 'disable', label: '停用' },
  { value: 'save_draft', label: '保存草稿', module: 'articles' },
  { value: 'generate_draft', label: '生成初稿', module: 'ai' },
  { value: 'rewrite', label: '改写', module: 'ai' },
  { value: 'summarize', label: '素材摘要', module: 'ai' },
  { value: 'recommend_opportunities', label: '推荐创作角度', module: 'ai' },
  { value: 'complete_article', label: '完成文章', module: 'articles' },
  { value: 'upload_file', label: '上传文件', module: 'files' },
  { value: 'create_material', label: '创建素材', module: 'materials' },
  { value: 'update_material', label: '更新素材', module: 'materials' },
  { value: 'convert_hotspot_to_material', label: '热点转素材', module: 'materials' },
  { value: 'cite_material', label: '引用素材', module: 'materials' },
  { value: 'collect_hotspots', label: '采集热点', module: 'hotspots' },
  { value: 'enrich_hotspot', label: '补全热点', module: 'hotspots' },
  { value: 'cleanup_hotspots', label: '清理热点', module: 'hotspots' },
  { value: 'refresh_recommendations', label: '刷新推荐', module: 'dashboard' },
  { value: 'start_writing_from_recommendation', label: '开始创作', module: 'workbench' },
  { value: 'set_current_strategy', label: '设为当前策略', module: 'content_strategies' },
  { value: 'test_model_connection', label: '测试模型连接', module: 'models' },
  { value: 'run_task', label: '执行任务', module: 'scheduled_tasks' },
  { value: 'update_task_config', label: '更新任务配置', module: 'scheduled_tasks' },
] satisfies OperationLogFacets['actions']

/** 纯日期格式：YYYY-MM-DD */
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/**
 * 将 dateTo 转成 createdAt 查询上界。纯日期（YYYY-MM-DD）钳制到当日 23:59:59.999，
 * 避免 lte 落在当日 00:00 导致 off-by-one 排除当日日志；完整日期时间串原样转换。
 */
function toDateToUpperBound(dateTo: string): Date {
  if (DATE_ONLY_PATTERN.test(dateTo)) {
    return new Date(`${dateTo}T23:59:59.999`)
  }
  return new Date(dateTo)
}

@Injectable()
export class OperationLogsService {
  private readonly logger = new Logger(OperationLogsService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly context: OperationContextService,
  ) {}

  /** 写入操作日志；写库失败仅记日志，不向调用方抛出 */
  async record(input: RecordOperationLogInput): Promise<void> {
    try {
      const context = this.context.get()
      const inferredDuration =
        context?.taskStartedAtMs !== undefined
          ? Date.now() - context.taskStartedAtMs
          : context?.requestStartedAtMs !== undefined
            ? Date.now() - context.requestStartedAtMs
            : null
      await this.prisma.operationLog.create({
        data: {
          actorType: input.actorType,
          actorId: input.actorId ?? null,
          actorName: input.actorName ?? null,
          module: input.module,
          action: input.action,
          result: input.result ?? OperationResult.Success,
          targetType: input.targetType ?? null,
          targetId: input.targetId ?? null,
          targetTitle: input.targetTitle ?? null,
          summary: input.summary,
          detail: this.sanitizedJson(input.detail),
          diff: this.sanitizedJson(input.diff),
          metadata: this.sanitizedJson(input.metadata),
          requestId: input.requestId ?? context?.requestId ?? null,
          correlationId: input.correlationId ?? null,
          traceId: input.traceId ?? null,
          taskRunId: input.taskRunId ?? context?.taskRunId ?? null,
          method: input.method ?? context?.method ?? null,
          path: input.path ?? context?.path ?? null,
          ip: input.ip ?? context?.ip ?? null,
          userAgent: input.userAgent ?? context?.userAgent ?? null,
          durationMs: input.durationMs ?? inferredDuration,
          errorCode: input.errorCode ?? null,
          errorMessage: input.errorMessage ?? null,
        },
      })
    } catch (error) {
      this.logger.error(
        `记录操作日志失败: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      )
    }
  }

  async list(query: OperationLogQuery): Promise<{
    items: OperationLogListItem[]
    total: number
    page: number
    pageSize: number
  }> {
    const {
      page = 1,
      pageSize = 20,
      keyword,
      module,
      action,
      result,
      actorType,
      targetType,
      targetId,
      dateFrom,
      dateTo,
    } = query

    const where: Prisma.OperationLogWhereInput = {
      ...(module ? { module } : {}),
      ...(action ? { action } : {}),
      ...(result ? { result } : {}),
      ...(actorType ? { actorType } : {}),
      ...(targetType ? { targetType } : {}),
      ...(targetId ? { targetId } : {}),
      ...(keyword
        ? {
            OR: [
              { summary: { contains: keyword } },
              { targetTitle: { contains: keyword } },
              { errorMessage: { contains: keyword } },
            ],
          }
        : {}),
      ...(dateFrom || dateTo
        ? {
            createdAt: {
              ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
              ...(dateTo ? { lte: toDateToUpperBound(dateTo) } : {}),
            },
          }
        : {}),
    }

    const [records, total] = await Promise.all([
      this.prisma.operationLog.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.operationLog.count({ where }),
    ])

    return {
      items: records.map((record) => this.mapListItem(record)),
      total,
      page,
      pageSize,
    }
  }

  async detail(id: string): Promise<OperationLogDetail> {
    const record = await this.prisma.operationLog.findUnique({ where: { id } })
    if (!record) throw new NotFoundException('操作日志不存在')
    return {
      ...this.mapListItem(record),
      detail: record.detail,
      diff: record.diff,
      metadata: record.metadata,
      requestId: record.requestId,
      correlationId: record.correlationId,
      traceId: record.traceId,
      taskRunId: record.taskRunId,
      method: record.method,
      path: record.path,
      ip: record.ip,
      userAgent: record.userAgent,
      errorCode: record.errorCode,
      errorMessage: record.errorMessage,
    }
  }

  facets(): OperationLogFacets {
    return {
      modules: OPERATION_LOG_MODULES,
      actions: OPERATION_LOG_ACTIONS,
      results: (Object.keys(OPERATION_RESULT_LABELS) as OperationResult[]).map(
        (value) => ({ value, label: OPERATION_RESULT_LABELS[value] }),
      ),
      actorTypes: (
        Object.keys(OPERATION_ACTOR_TYPE_LABELS) as OperationActorType[]
      ).map((value) => ({ value, label: OPERATION_ACTOR_TYPE_LABELS[value] })),
    }
  }

  private sanitizedJson(
    value: unknown,
  ): Prisma.OperationLogCreateInput['detail'] {
    if (value === undefined) return undefined
    if (value === null) return Prisma.DbNull
    return sanitizeOperationLogValue(value) as Prisma.InputJsonValue
  }

  private mapListItem(record: OperationLogRecord): OperationLogListItem {
    return {
      id: record.id,
      actorType: record.actorType,
      actorId: record.actorId,
      actorName: record.actorName,
      module: record.module,
      action: record.action,
      result: record.result,
      targetType: record.targetType,
      targetId: record.targetId,
      targetTitle: record.targetTitle,
      summary: record.summary,
      durationMs: record.durationMs,
      createdAt: record.createdAt.toISOString(),
    }
  }
}
