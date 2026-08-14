import {
  Inject,
  Injectable,
  BadRequestException,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common'
import { SchedulerRegistry } from '@nestjs/schedule'
import { CronJob } from 'cron'
import { OperationActorType, OperationResult } from '@vibe-scribe/shared'
import type { Prisma } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import { OperationContextService } from '../operation-logs/operation-context.service'
import type { ScheduledTask } from './task.interface'
import type { UpdateTaskConfigDto } from './dto/update-task-config.dto'

/** 任务注册表注入 token（providers 用 factory 注入依赖后实例化任务） */
export const TASKS = 'SCHEDULED_TASKS'

/** 一次任务运行的管理视图（列表 lastRun / 立即执行返回） */
export interface TaskRunView {
  runId?: string
  taskKey: string
  taskName: string
  status: 'success' | 'failed' | 'skipped'
  detail?: string
  errorMessage?: string
  params?: Record<string, unknown>
  startedAt: Date
  finishedAt?: Date
}

/** 任务的生效配置（DB 优先，env 兜底，最后默认值） */
export interface TaskEffectiveConfig {
  schedule: string
  enabled: boolean
  /** 是否有 DB 配置行（前端据此区分「默认」与「已配置」） */
  configured: boolean
  params: Record<string, unknown> | null
}

@Injectable()
export class ScheduledTasksService implements OnApplicationBootstrap {
  /** 正在执行的任务 key（防重入：同一任务上次未结束则跳过本次） */
  private readonly running = new Set<string>()

  constructor(
    private readonly prisma: PrismaService,
    private readonly schedulerRegistry: SchedulerRegistry,
    @Inject(TASKS) private readonly tasks: ScheduledTask[],
    private readonly operationLogs: OperationLogsService,
    private readonly operationContext: OperationContextService,
  ) {}

  /** 应用启动后按生效配置注册 cron（DB 配置 > env > 默认；总开关关闭则全部不注册） */
  async onApplicationBootstrap(): Promise<void> {
    if ((process.env.TASK_SCHEDULING_ENABLED ?? 'true') === 'false') return
    const rows = await this.prisma.scheduledTaskConfig.findMany()
    const configByKey = new Map(rows.map((r) => [r.taskKey, r]))
    for (const task of this.tasks) {
      this.registerTask(task, this.effective(task, configByKey.get(task.key) ?? null))
    }
  }

  /** 注册/重建任务的 cron 任务：先删旧再建新（配置变更即时生效） */
  private registerTask(task: ScheduledTask, cfg: TaskEffectiveConfig): void {
    if (this.schedulerRegistry.doesExist('cron', task.key)) {
      this.schedulerRegistry.deleteCronJob(task.key)
    }
    if (!cfg.enabled) return
    const job = new CronJob(cfg.schedule, () => void this.runTask(task.key), null, true)
    this.schedulerRegistry.addCronJob(task.key, job)
  }

  /** 任务列表（含生效 cron/开关、可配置参数元信息与最近一次运行） */
  async listTasks(): Promise<Array<Record<string, unknown>>> {
    const rows = await this.prisma.scheduledTaskConfig.findMany()
    const configByKey = new Map(rows.map((r) => [r.taskKey, r]))
    const views: Array<Record<string, unknown>> = []
    for (const task of this.tasks) {
      const cfg = this.effective(task, configByKey.get(task.key) ?? null)
      const lastRun = await this.prisma.scheduledTaskRun.findFirst({
        where: { taskKey: task.key },
        orderBy: { startedAt: 'desc' },
        select: {
          status: true,
          detail: true,
          errorMessage: true,
          params: true,
          startedAt: true,
          finishedAt: true,
        },
      })
      views.push({
        key: task.key,
        name: task.name,
        description: task.description,
        schedule: cfg.schedule,
        enabled: cfg.enabled,
        configured: cfg.configured,
        configurable: Boolean(task.paramsMeta?.length),
        paramsMeta: task.paramsMeta ?? [],
        params:
          cfg.params == null && !task.paramsMeta?.length
            ? null
            : task.normalizeParams(cfg.params),
        lastRun,
      })
    }
    return views
  }

  /** 最近运行历史 */
  async recentRuns(taskKey?: string, limit = 20): Promise<unknown[]> {
    return this.prisma.scheduledTaskRun.findMany({
      where: taskKey ? { taskKey } : {},
      orderBy: { startedAt: 'desc' },
      take: Math.min(limit, 100),
    })
  }

  /** 查询任务生效配置（含 DB 存储的 params 与是否已配置） */
  async getConfig(key: string) {
    const task = this.findTask(key)
    const row = await this.prisma.scheduledTaskConfig.findUnique({
      where: { taskKey: key },
    })
    const cfg = this.effective(task, row)
    return {
      schedule: cfg.schedule,
      enabled: cfg.enabled,
      configured: cfg.configured,
      params:
        cfg.params == null && !task.paramsMeta?.length
          ? null
          : task.normalizeParams(cfg.params),
    }
  }

  /** 更新任务配置：cron/开关/参数入库，改动后立即重建 cron 任务 */
  async updateConfig(key: string, dto: UpdateTaskConfigDto) {
    const task = this.findTask(key)
    if (dto.cron !== undefined) this.validateCron(dto.cron)
    const current = await this.prisma.scheduledTaskConfig.findUnique({
      where: { taskKey: key },
    })
    const storedParams =
      dto.params !== undefined ? task.normalizeParams(dto.params) : current?.params
    const merged = {
      cron: dto.cron ?? current?.cron ?? null,
      enabled: dto.enabled ?? current?.enabled ?? true,
      // 未传 params 时不写入（保留当前值 / 新建默认空）
      ...(storedParams == null ? {} : { params: storedParams as Prisma.InputJsonValue }),
    }
    const row = await this.prisma.scheduledTaskConfig.upsert({
      where: { taskKey: key },
      update: merged,
      create: { taskKey: key, ...merged },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'scheduled_tasks',
      action: 'update_task_config',
      targetType: 'scheduled_task',
      targetId: key,
      targetTitle: task.name,
      summary: `更新任务配置：${task.name}`,
      detail: { cron: merged.cron, enabled: merged.enabled },
    })
    // 立即重建 cron（总开关关闭时不注册）
    if ((process.env.TASK_SCHEDULING_ENABLED ?? 'true') !== 'false') {
      this.registerTask(task, this.effective(task, row))
    }
    return this.getConfig(key)
  }

  /**
   * 立即执行任务（cron 与 run-now API 共用）：防重入 + 运行历史持久化。
   * - 任务内部失败不抛错，返回 status='failed' 并落库，便于 cron 与 API 统一消费
   * - 未知任务抛 40400
   * - 本次实际使用的参数（result.params）一并落库，供运行历史审计
   */
  async runTask(key: string): Promise<TaskRunView> {
    const task = this.findTask(key)
    if (this.running.has(key)) {
      await this.operationLogs.record({
        actorType: OperationActorType.ScheduledTask,
        module: 'scheduled_tasks',
        action: 'run_task',
        targetType: 'scheduled_task',
        targetId: key,
        targetTitle: task.name,
        result: OperationResult.PartialSuccess,
        summary: `执行任务跳过（正在执行中）：${task.name}`,
      })
      return {
        taskKey: key,
        taskName: task.name,
        status: 'skipped',
        detail: '任务正在执行中，跳过本次',
        startedAt: new Date(),
      }
    }

    this.running.add(key)
    const startedAt = new Date()
    const runId = randomUUID()
    return this.operationContext.run(
      { taskRunId: runId, taskKey: key, taskStartedAtMs: startedAt.getTime() },
      async () => {
        try {
          const config = await this.prisma.scheduledTaskConfig.findUnique({
            where: { taskKey: key },
          })
          const params = task.normalizeParams(config?.params ?? null)
          const result = await task.run(params)
          const finishedAt = new Date()
          await this.prisma.scheduledTaskRun.create({
            data: {
              id: runId,
              taskKey: key,
              taskName: task.name,
              status: 'success',
              detail: result.detail,
              params: result.params as Prisma.InputJsonValue | undefined,
              startedAt,
              finishedAt,
            },
          })
          await this.operationLogs.record({
            actorType: OperationActorType.ScheduledTask,
            module: 'scheduled_tasks',
            action: 'run_task',
            targetType: 'scheduled_task',
            targetId: key,
            targetTitle: task.name,
            result:
              result.outcome === OperationResult.PartialSuccess
                ? OperationResult.PartialSuccess
                : OperationResult.Success,
            taskRunId: runId,
            durationMs: finishedAt.getTime() - startedAt.getTime(),
            summary: `执行任务成功：${task.name}`,
            detail: { runId },
          })
          return {
            taskKey: key,
            taskName: task.name,
            status: 'success',
            detail: result.detail,
            params: result.params,
            startedAt,
            finishedAt,
            runId,
          }
        } catch (err) {
          const finishedAt = new Date()
          const message = err instanceof Error ? err.message : String(err)
          await this.prisma.scheduledTaskRun.create({
            data: {
              id: runId,
              taskKey: key,
              taskName: task.name,
              status: 'failed',
              errorMessage: message,
              startedAt,
              finishedAt,
            },
          })
          await this.operationLogs.record({
            actorType: OperationActorType.ScheduledTask,
            module: 'scheduled_tasks',
            action: 'run_task',
            targetType: 'scheduled_task',
            targetId: key,
            targetTitle: task.name,
            result: OperationResult.Failed,
            taskRunId: runId,
            durationMs: finishedAt.getTime() - startedAt.getTime(),
            errorCode: 'TASK_RUN_FAILED',
            errorMessage: message,
            summary: `执行任务失败：${task.name}`,
          })
          return {
            taskKey: key,
            taskName: task.name,
            status: 'failed',
            errorMessage: message,
            startedAt,
            finishedAt,
            runId,
          }
        } finally {
          this.running.delete(key)
        }
      },
    )
  }

  private findTask(key: string): ScheduledTask {
    const task = this.tasks.find((t) => t.key === key)
    if (!task) throw new NotFoundException(`未知定时任务: ${key}`)
    return task
  }

  /** 合并生效配置：DB 行（cron/enabled/params）> env 覆盖 > 任务默认值 */
  private effective(
    task: ScheduledTask,
    row: { cron: string | null; enabled: boolean | null; params: unknown } | null,
  ): TaskEffectiveConfig {
    const envCron = process.env[`TASK_${this.envKey(task.key)}_CRON`]
    const envEnabled = process.env[`TASK_${this.envKey(task.key)}_ENABLED`]
    return {
      schedule: row?.cron ?? envCron ?? task.defaultSchedule,
      enabled:
        row?.enabled ??
        (envEnabled !== undefined ? envEnabled !== 'false' : task.enabledByDefault),
      configured: Boolean(row),
      params: (row?.params as Record<string, unknown> | null) ?? null,
    }
  }

  /** env 覆盖键：'heat.refresh' → 'HEAT_REFRESH' */
  private envKey(key: string): string {
    return key.toUpperCase().replace(/\./g, '_')
  }

  private validateCron(schedule: string): void {
    try {
      const job = new CronJob(schedule, () => undefined, null, false)
      job.stop()
    } catch {
      throw new BadRequestException('cron 表达式无法解析')
    }
  }
}
