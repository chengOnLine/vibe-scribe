import { Test, TestingModule } from '@nestjs/testing'
import { BadRequestException, NotFoundException } from '@nestjs/common'
import { SchedulerRegistry } from '@nestjs/schedule'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import { OperationContextService } from '../operation-logs/operation-context.service'
import { ScheduledTasksService, TASKS } from './scheduled-tasks.service'
import type { ScheduledTask } from './task.interface'

const taskA: ScheduledTask = {
  key: 'a.task',
  name: '任务A',
  description: 'A',
  defaultSchedule: '0 3 * * *',
  enabledByDefault: true,
  normalizeParams: jest.fn((params) =>
    params && typeof params === 'object' ? (params as Record<string, unknown>) : {},
  ),
  run: jest.fn(),
}
const taskB: ScheduledTask = {
  key: 'b.task',
  name: '任务B',
  description: 'B',
  defaultSchedule: '0 4 * * *',
  enabledByDefault: false,
  normalizeParams: jest.fn((params) =>
    params && typeof params === 'object' ? (params as Record<string, unknown>) : {},
  ),
  run: jest.fn(),
}
/** 带可配置参数的任务（驱动配置弹窗/参数落库） */
const taskC: ScheduledTask = {
  key: 'hotspot.collect',
  name: '定时采集热点',
  description: 'C',
  defaultSchedule: '0 2 * * *',
  enabledByDefault: true,
  paramsMeta: [
    { key: 'sourceIds', label: '信源', type: 'multiSource' },
    { key: 'skipEnrich', label: '跳过 AI 富化', type: 'boolean' },
  ],
  normalizeParams: jest.fn((params) => ({
    sourceIds: (params as Record<string, unknown> | null)?.sourceIds ?? [],
    keyword: (params as Record<string, unknown> | null)?.keyword,
    skipEnrich: (params as Record<string, unknown> | null)?.skipEnrich ?? false,
  })),
  run: jest.fn(),
}

describe('ScheduledTasksService', () => {
  let service: ScheduledTasksService
  let operationLogs: { record: jest.Mock }
  let operationContext: OperationContextService
  let prisma: {
    scheduledTaskRun: { create: jest.Mock; findMany: jest.Mock; findFirst: jest.Mock }
    scheduledTaskConfig: { findMany: jest.Mock; findUnique: jest.Mock; upsert: jest.Mock }
  }
  const schedulerRegistry = {
    addCronJob: jest.fn(),
    deleteCronJob: jest.fn(),
    doesExist: jest.fn(),
  }

  const keepEnv = new Map<string, string | undefined>()
  const envKeys = [
    'TASK_SCHEDULING_ENABLED',
    'TASK_A_TASK_CRON',
    'TASK_A_TASK_ENABLED',
    'TASK_B_TASK_CRON',
    'TASK_B_TASK_ENABLED',
  ]

  beforeEach(async () => {
    for (const k of envKeys) keepEnv.set(k, process.env[k])
    for (const k of envKeys) delete process.env[k]

    prisma = {
      scheduledTaskRun: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
      scheduledTaskConfig: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
    }
    schedulerRegistry.addCronJob.mockReset()
    schedulerRegistry.deleteCronJob.mockReset()
    schedulerRegistry.doesExist.mockReset()
    schedulerRegistry.doesExist.mockReturnValue(false)
    ;(taskA.run as jest.Mock).mockReset()
    ;(taskB.run as jest.Mock).mockReset()
    ;(taskC.run as jest.Mock).mockReset()
    ;(taskA.normalizeParams as jest.Mock).mockClear()
    ;(taskB.normalizeParams as jest.Mock).mockClear()
    ;(taskC.normalizeParams as jest.Mock).mockClear()

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduledTasksService,
        { provide: PrismaService, useValue: prisma },
        { provide: TASKS, useValue: [taskA, taskB, taskC] },
        { provide: SchedulerRegistry, useValue: schedulerRegistry },
        { provide: OperationLogsService, useValue: { record: jest.fn() } },
        OperationContextService,
      ],
    }).compile()

    service = module.get(ScheduledTasksService)
    operationLogs = module.get(OperationLogsService)
    operationContext = module.get(OperationContextService)
  })

  afterEach(() => {
    jest.useRealTimers()
    for (const k of envKeys) {
      const v = keepEnv.get(k)
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
    // 停掉 bootstrap 测试里 start=true 创建的 CronJob，避免计时器泄漏导致 jest worker 无法优雅退出
    for (const [, job] of schedulerRegistry.addCronJob.mock.calls) {
      if (job && typeof job.stop === 'function') job.stop()
    }
  })

  describe('onApplicationBootstrap', () => {
    it('仅为默认启用的任务注册 cron', async () => {
      prisma.scheduledTaskConfig.findMany.mockResolvedValue([])
      await service.onApplicationBootstrap()
      expect(schedulerRegistry.addCronJob).toHaveBeenCalledTimes(2)
      expect(schedulerRegistry.addCronJob).toHaveBeenCalledWith('a.task', expect.anything())
      expect(schedulerRegistry.addCronJob).toHaveBeenCalledWith('hotspot.collect', expect.anything())
      expect(schedulerRegistry.addCronJob).not.toHaveBeenCalledWith('b.task', expect.anything())
    })

    it('env TASK_<KEY>_ENABLED=false 可关闭默认启用的任务', async () => {
      process.env.TASK_A_TASK_ENABLED = 'false'
      prisma.scheduledTaskConfig.findMany.mockResolvedValue([])
      await service.onApplicationBootstrap()
      expect(schedulerRegistry.addCronJob).not.toHaveBeenCalledWith('a.task', expect.anything())
    })

    it('env TASK_<KEY>_CRON 可覆盖默认 cron 表达式', async () => {
      process.env.TASK_A_TASK_CRON = '0 9 * * 1'
      prisma.scheduledTaskConfig.findMany.mockResolvedValue([])
      await service.onApplicationBootstrap()
      const calls = schedulerRegistry.addCronJob.mock.calls
      const job = calls.find(([name]) => name === 'a.task')[1]
      expect(job.cronTime.source).toBe('0 9 * * 1')
    })

    it('DB 配置优先于 env 与默认值（cron/开关/参数）', async () => {
      process.env.TASK_A_TASK_CRON = '0 9 * * 1'
      prisma.scheduledTaskConfig.findMany.mockResolvedValue([
        { taskKey: 'a.task', cron: '0 5 * * *', enabled: false, params: { keyword: 'AI' } },
      ])
      await service.onApplicationBootstrap()
      // DB 说 a.task 停用 → 不注册；hotspot.collect 无 DB 行 → 按默认注册
      expect(schedulerRegistry.addCronJob).not.toHaveBeenCalledWith('a.task', expect.anything())
      expect(schedulerRegistry.addCronJob).toHaveBeenCalledWith('hotspot.collect', expect.anything())
    })

    it('TASK_SCHEDULING_ENABLED=false 时全部不注册', async () => {
      process.env.TASK_SCHEDULING_ENABLED = 'false'
      prisma.scheduledTaskConfig.findMany.mockResolvedValue([])
      await service.onApplicationBootstrap()
      expect(schedulerRegistry.addCronJob).not.toHaveBeenCalled()
    })
  })

  describe('runTask', () => {
    it('未知任务抛 NotFound', async () => {
      await expect(service.runTask('nope')).rejects.toBeInstanceOf(NotFoundException)
    })

    it('成功执行并落库运行历史（含本次参数）', async () => {
      prisma.scheduledTaskConfig.findUnique.mockResolvedValue({
        params: { sourceIds: ['s1'], keyword: 'AI', skipEnrich: true },
      })
      ;(taskC.run as jest.Mock).mockResolvedValue({
        ok: true,
        detail: '采集新增 3 条',
        params: { sourceIds: ['s1'], keyword: 'AI', skipEnrich: true },
      })
      prisma.scheduledTaskRun.create.mockResolvedValue({ id: 'run-1' })

      const result = await service.runTask('hotspot.collect')

      expect(taskC.normalizeParams).toHaveBeenCalledWith({
        sourceIds: ['s1'],
        keyword: 'AI',
        skipEnrich: true,
      })
      expect(taskC.run).toHaveBeenCalledWith({
        sourceIds: ['s1'],
        keyword: 'AI',
        skipEnrich: true,
      })

      expect(result).toMatchObject({
        status: 'success',
        detail: '采集新增 3 条',
        runId: expect.any(String),
        params: { sourceIds: ['s1'], keyword: 'AI', skipEnrich: true },
      })
      expect(prisma.scheduledTaskRun.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          id: result.runId,
          taskKey: 'hotspot.collect',
          status: 'success',
          params: { sourceIds: ['s1'], keyword: 'AI', skipEnrich: true },
        }),
      })
    })

    it('任务失败记录 failed 且不抛错（cron 可安全消费）', async () => {
      ;(taskA.run as jest.Mock).mockRejectedValue(new Error('执行出错'))
      prisma.scheduledTaskRun.create.mockResolvedValue({ id: 'run-fail' })

      const result = await service.runTask('a.task')

      expect(result.status).toBe('failed')
      expect(result.errorMessage).toBe('执行出错')
      expect(prisma.scheduledTaskRun.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ taskKey: 'a.task', status: 'failed' }),
      })
    })

    it('同一任务重入时返回 skipped 且不落库', async () => {
      let resolveRun: (v: unknown) => void
      ;(taskA.run as jest.Mock).mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveRun = resolve
          }),
      )
      // 第一次调用最终成功落库，需要 create 返回含 id 的 run 记录
      prisma.scheduledTaskRun.create.mockResolvedValue({ id: 'run-ok' })

      const first = service.runTask('a.task')
      // 第一次尚未结束，第二次应跳过
      const second = await service.runTask('a.task')
      expect(second.status).toBe('skipped')
      // 跳过视图同样携带时间戳（TaskRunView.startedAt 必填）
      expect(second.startedAt).toBeInstanceOf(Date)

      resolveRun!({ ok: true, detail: 'A 完成' })
      await first
    })

    it('成功执行记录操作日志（含 taskRunId）', async () => {
      ;(taskC.run as jest.Mock).mockResolvedValue({
        ok: true,
        detail: '采集新增 3 条',
        params: { sourceIds: ['s1'] },
      })
      prisma.scheduledTaskRun.create.mockResolvedValue({ id: 'run-1' })

      const result = await service.runTask('hotspot.collect')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorType: 'scheduled_task',
          module: 'scheduled_tasks',
          action: 'run_task',
          result: 'success',
          taskRunId: result.runId,
          summary: '执行任务成功：定时采集热点',
          detail: { runId: result.runId },
        }),
      )
    })

    it('任务执行前生成 runId，并在内层上下文与外层日志记录一致耗时', async () => {
      jest.useFakeTimers()
      jest.setSystemTime(new Date('2026-08-14T04:00:00.000Z'))
      prisma.scheduledTaskConfig.findUnique.mockResolvedValue({ params: { sourceIds: [] } })
      let innerTaskRunId: string | undefined
      ;(taskC.run as jest.Mock).mockImplementation(async () => {
        innerTaskRunId = operationContext.get()?.taskRunId
        jest.setSystemTime(new Date('2026-08-14T04:00:00.075Z'))
        return { ok: true, detail: '采集完成', params: { sourceIds: [] } }
      })
      prisma.scheduledTaskRun.create.mockImplementation(async ({ data }) => ({
        id: data.id,
      }))

      const result = await service.runTask('hotspot.collect')

      expect(result.runId).toEqual(expect.any(String))
      expect(innerTaskRunId).toBe(result.runId)
      expect(prisma.scheduledTaskRun.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ id: result.runId }),
      })
      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          taskRunId: result.runId,
          durationMs: 75,
        }),
      )
    })

    it('部分成功任务的运行历史保持 success，操作日志记录 partial_success', async () => {
      ;(taskC.run as jest.Mock).mockResolvedValue({
        ok: true,
        outcome: 'partial_success',
        detail: '采集完成，1 个信源失败',
        params: { sourceIds: [] },
      })
      prisma.scheduledTaskRun.create.mockImplementation(async ({ data }) => ({ id: data.id }))

      const result = await service.runTask('hotspot.collect')

      expect(result.status).toBe('success')
      expect(prisma.scheduledTaskRun.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ status: 'success' }),
      })
      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({ result: 'partial_success' }),
      )
    })

    it('任务失败记录 failed 日志（含 taskRunId 与 errorMessage）', async () => {
      ;(taskA.run as jest.Mock).mockRejectedValue(new Error('执行出错'))
      prisma.scheduledTaskRun.create.mockResolvedValue({ id: 'run-fail' })

      const result = await service.runTask('a.task')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorType: 'scheduled_task',
          module: 'scheduled_tasks',
          action: 'run_task',
          result: 'failed',
          taskRunId: result.runId,
          errorCode: 'TASK_RUN_FAILED',
          errorMessage: '执行出错',
          summary: '执行任务失败：任务A',
        }),
      )
    })

    it('重入跳过记录 partial_success 日志', async () => {
      let resolveRun: (v: unknown) => void
      ;(taskA.run as jest.Mock).mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveRun = resolve
          }),
      )
      // 第一次调用最终成功落库，需要 create 返回含 id 的 run 记录
      prisma.scheduledTaskRun.create.mockResolvedValue({ id: 'run-ok' })

      const first = service.runTask('a.task')
      await service.runTask('a.task') // 第二次被跳过
      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'run_task',
          result: 'partial_success',
          summary: '执行任务跳过（正在执行中）：任务A',
        }),
      )

      resolveRun!({ ok: true, detail: 'A 完成' })
      await first
    })
  })

  describe('getConfig / updateConfig', () => {
    it('updateConfig 拒绝五段但无法解析的 cron', async () => {
      prisma.scheduledTaskConfig.findUnique.mockResolvedValue(null)

      await expect(
        service.updateConfig('a.task', { cron: '99 99 * * *' }),
      ).rejects.toBeInstanceOf(BadRequestException)
      expect(prisma.scheduledTaskConfig.upsert).not.toHaveBeenCalled()
    })

    it('updateConfig 在入库前调用任务参数归一化', async () => {
      const row = {
        taskKey: 'hotspot.collect',
        cron: null,
        enabled: true,
        params: { sourceIds: ['s1'], keyword: 'AI', skipEnrich: true },
      }
      prisma.scheduledTaskConfig.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(row)
      prisma.scheduledTaskConfig.upsert.mockResolvedValue(row)

      await service.updateConfig('hotspot.collect', {
        params: { sourceIds: ['s1'], keyword: 'AI', skipEnrich: true },
      })

      expect(taskC.normalizeParams).toHaveBeenCalledWith({
        sourceIds: ['s1'],
        keyword: 'AI',
        skipEnrich: true,
      })
      expect(prisma.scheduledTaskConfig.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({
            params: { sourceIds: ['s1'], keyword: 'AI', skipEnrich: true },
          }),
        }),
      )
    })

    it('getConfig 合并 DB > env > 默认', async () => {
      prisma.scheduledTaskConfig.findUnique.mockResolvedValue({
        taskKey: 'a.task',
        cron: '0 7 * * *',
        enabled: false,
        params: { sourceIds: ['s1'] },
      })
      const cfg = await service.getConfig('a.task')
      expect(cfg).toEqual({
        schedule: '0 7 * * *',
        enabled: false,
        configured: true,
        params: { sourceIds: ['s1'] },
      })
    })

    it('getConfig 无 DB 行时回落到 env/默认', async () => {
      process.env.TASK_A_TASK_CRON = '0 6 * * *'
      prisma.scheduledTaskConfig.findUnique.mockResolvedValue(null)
      const cfg = await service.getConfig('a.task')
      expect(cfg).toEqual({
        schedule: '0 6 * * *',
        enabled: true,
        configured: false,
        params: null,
      })
    })

    it('updateConfig upsert 配置并立即重建 cron', async () => {
      const upsertedRow = {
        taskKey: 'hotspot.collect',
        cron: '0 8 * * *',
        enabled: true,
        params: { sourceIds: [], keyword: 'AI', skipEnrich: true },
      }
      // 第一次 findUnique 读当前配置（无行），第二次 getConfig 回读落库后的行
      prisma.scheduledTaskConfig.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(upsertedRow)
      prisma.scheduledTaskConfig.upsert.mockResolvedValue(upsertedRow)
      schedulerRegistry.doesExist.mockReturnValue(true)

      const cfg = await service.updateConfig('hotspot.collect', {
        cron: '0 8 * * *',
        enabled: true,
        params: { sourceIds: [], keyword: 'AI', skipEnrich: true },
      })

      expect(prisma.scheduledTaskConfig.upsert).toHaveBeenCalledWith({
        where: { taskKey: 'hotspot.collect' },
        update: expect.objectContaining({ cron: '0 8 * * *' }),
        create: expect.objectContaining({ taskKey: 'hotspot.collect', cron: '0 8 * * *' }),
      })
      // 旧 cron 删除 + 新 cron 重建（改动即时生效）
      expect(schedulerRegistry.deleteCronJob).toHaveBeenCalledWith('hotspot.collect')
      const job = schedulerRegistry.addCronJob.mock.calls.find(([n]) => n === 'hotspot.collect')[1]
      expect(job.cronTime.source).toBe('0 8 * * *')
      expect(cfg).toMatchObject({ schedule: '0 8 * * *', params: expect.anything() })
    })

    it('updateConfig 记录更新任务配置日志', async () => {
      const upsertedRow = {
        taskKey: 'hotspot.collect',
        cron: '0 8 * * *',
        enabled: true,
        params: null,
      }
      prisma.scheduledTaskConfig.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(upsertedRow)
      prisma.scheduledTaskConfig.upsert.mockResolvedValue(upsertedRow)
      schedulerRegistry.doesExist.mockReturnValue(true)

      await service.updateConfig('hotspot.collect', {
        cron: '0 8 * * *',
        enabled: true,
      })

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorType: 'user',
          module: 'scheduled_tasks',
          action: 'update_task_config',
          targetType: 'scheduled_task',
          targetId: 'hotspot.collect',
          summary: '更新任务配置：定时采集热点',
          detail: { cron: '0 8 * * *', enabled: true },
        }),
      )
    })
  })

  describe('listTasks', () => {
    it('返回任务视图（含 cron、开关、可配置参数与最近一次运行）', async () => {
      prisma.scheduledTaskConfig.findMany.mockResolvedValue([
        { taskKey: 'hotspot.collect', cron: '0 2 * * *', enabled: true, params: { keyword: 'AI' } },
      ])
      prisma.scheduledTaskRun.findFirst.mockResolvedValue({
        status: 'success',
        detail: '采集新增 3 条',
        startedAt: new Date('2026-08-08T03:00:00Z'),
      })

      const views = await service.listTasks()

      expect(views).toHaveLength(3)
      const collect = views.find((v) => v.key === 'hotspot.collect')
      expect(collect).toMatchObject({
        name: '定时采集热点',
        schedule: '0 2 * * *',
        enabled: true,
        configured: true,
        configurable: true,
        params: { keyword: 'AI' },
        paramsMeta: expect.arrayContaining([expect.objectContaining({ key: 'skipEnrich' })]),
        lastRun: expect.objectContaining({ status: 'success' }),
      })
      // 无 DB 行的任务：configured=false、无参数
      const a = views.find((v) => v.key === 'a.task')
      expect(a).toMatchObject({ schedule: '0 3 * * *', enabled: true, configured: false, configurable: false, params: null })
    })
  })

  describe('recentRuns', () => {
    it('按 taskKey 过滤并按时间倒序', async () => {
      prisma.scheduledTaskRun.findMany.mockResolvedValue([])
      await service.recentRuns('a.task', 5)
      expect(prisma.scheduledTaskRun.findMany).toHaveBeenCalledWith({
        where: { taskKey: 'a.task' },
        orderBy: { startedAt: 'desc' },
        take: 5,
      })
    })

    it('不指定 taskKey 时查全部', async () => {
      prisma.scheduledTaskRun.findMany.mockResolvedValue([])
      await service.recentRuns()
      expect(prisma.scheduledTaskRun.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { startedAt: 'desc' },
        take: 20,
      })
    })
  })
})
