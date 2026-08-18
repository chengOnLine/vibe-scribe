import { Test, TestingModule } from '@nestjs/testing'
import { NotFoundException } from '@nestjs/common'
import { OperationActorType } from '@vibe-scribe/shared'
import { OperationLogsService } from './operation-logs.service'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationContextService } from './operation-context.service'

const createdAt = new Date('2026-08-05T10:00:00.000Z')

const operationLogRecord = {
  id: 'log-1',
  actorType: 'user',
  actorId: 'u-1',
  actorName: '本地用户',
  module: 'articles',
  action: 'update',
  result: 'success',
  targetType: 'article',
  targetId: 'a-1',
  targetTitle: '文章标题',
  summary: '更新文章',
  detail: null,
  diff: null,
  metadata: null,
  requestId: null,
  correlationId: null,
  traceId: null,
  taskRunId: null,
  method: 'PUT',
  path: '/api/articles/a-1',
  ip: '127.0.0.1',
  userAgent: null,
  durationMs: 12,
  errorCode: null,
  errorMessage: null,
  createdAt,
}

function createMockPrisma() {
  return {
    operationLog: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
    },
  }
}

describe('OperationLogsService', () => {
  let service: OperationLogsService
  let prisma: ReturnType<typeof createMockPrisma>
  let context: OperationContextService

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OperationLogsService,
        OperationContextService,
        { provide: PrismaService, useValue: createMockPrisma() },
      ],
    }).compile()

    service = module.get<OperationLogsService>(OperationLogsService)
    prisma = module.get(PrismaService)
    context = module.get(OperationContextService)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('record 持久化清洗后的 payload，result 默认 success', async () => {
    prisma.operationLog.create.mockResolvedValue({ id: 'log-1' })
    await service.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'update',
      summary: '更新文章',
      detail: {
        headers: { authorization: 'Bearer sk-1' },
        apiKey: 'sk-2',
      },
    })
    expect(prisma.operationLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorType: 'user',
        module: 'articles',
        action: 'update',
        summary: '更新文章',
        result: 'success',
        detail: {
          headers: { authorization: '[REDACTED]' },
          apiKey: '[REDACTED]',
        },
      }),
    })
  })

  it('record 标量字段原样写入，detail 不传时省略', async () => {
    prisma.operationLog.create.mockResolvedValue({ id: 'log-1' })
    await service.record({
      actorType: OperationActorType.System,
      actorId: 'u-1',
      actorName: '系统',
      module: 'ai',
      action: 'generate_draft',
      summary: '生成初稿',
      result: 'failed',
      targetType: 'article',
      targetId: 'a-1',
      targetTitle: '标题',
      errorCode: '50010',
      errorMessage: 'AI 调用失败',
      durationMs: 300,
    })
    const data = prisma.operationLog.create.mock.calls[0][0].data
    expect(data).toMatchObject({
      actorType: 'system',
      actorId: 'u-1',
      actorName: '系统',
      module: 'ai',
      action: 'generate_draft',
      result: 'failed',
      targetType: 'article',
      targetId: 'a-1',
      targetTitle: '标题',
      errorCode: '50010',
      errorMessage: 'AI 调用失败',
      durationMs: 300,
    })
    expect(data.detail).toBeUndefined()
  })

  it('record 未显式传入字段时自动补齐 HTTP 上下文与耗时', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(125)
    prisma.operationLog.create.mockResolvedValue({ id: 'log-1' })

    await context.run(
      {
        requestId: 'req-1',
        method: 'POST',
        path: '/api/hotspots/collect',
        ip: '127.0.0.1',
        userAgent: 'jest',
        requestStartedAtMs: 100,
      },
      () =>
        service.record({
          actorType: OperationActorType.User,
          module: 'hotspots',
          action: 'collect_hotspots',
          summary: '采集热点',
        }),
    )

    expect(prisma.operationLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        requestId: 'req-1',
        method: 'POST',
        path: '/api/hotspots/collect',
        ip: '127.0.0.1',
        userAgent: 'jest',
        durationMs: 25,
      }),
    })
  })

  it('record 显式字段优先，未显式耗时时优先使用任务开始时间', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(260)
    prisma.operationLog.create.mockResolvedValue({ id: 'log-1' })

    await context.run(
      {
        requestId: 'req-1',
        requestStartedAtMs: 100,
        taskRunId: 'run-1',
        taskStartedAtMs: 200,
      },
      () =>
        service.record({
          actorType: OperationActorType.ScheduledTask,
          module: 'scheduled_tasks',
          action: 'run_task',
          summary: '执行任务',
          requestId: 'explicit',
        }),
    )

    expect(prisma.operationLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        requestId: 'explicit',
        taskRunId: 'run-1',
        durationMs: 60,
      }),
    })
  })

  it('record 捕获 Prisma 写入错误，不向调用方抛出', async () => {
    prisma.operationLog.create.mockRejectedValue(new Error('db down'))
    await expect(
      service.record({
        actorType: OperationActorType.User,
        module: 'materials',
        action: 'create',
        summary: '创建素材',
      }),
    ).resolves.toBeUndefined()
  })

  it('list 按 module/action/result/日期过滤并分页', async () => {
    prisma.operationLog.findMany.mockResolvedValue([operationLogRecord])
    prisma.operationLog.count.mockResolvedValue(1)
    const result = await service.list({
      page: 1,
      pageSize: 10,
      module: 'articles',
      action: 'update',
      result: 'failed',
      dateFrom: '2026-08-01T00:00:00.000Z',
      dateTo: '2026-08-10T23:59:59.000Z',
    })
    expect(result.total).toBe(1)
    expect(result.page).toBe(1)
    expect(result.pageSize).toBe(10)
    expect(result.items[0]).toMatchObject({ id: 'log-1', summary: '更新文章' })
    expect(result.items[0].createdAt).toBe(createdAt.toISOString())
    expect(prisma.operationLog.findMany).toHaveBeenCalledWith({
      where: {
        module: 'articles',
        action: 'update',
        result: 'failed',
        createdAt: {
          gte: new Date('2026-08-01T00:00:00.000Z'),
          lte: new Date('2026-08-10T23:59:59.000Z'),
        },
      },
      skip: 0,
      take: 10,
      orderBy: { createdAt: 'desc' },
    })
  })

  it('list 默认分页与 keyword OR 过滤', async () => {
    prisma.operationLog.findMany.mockResolvedValue([])
    prisma.operationLog.count.mockResolvedValue(0)
    await service.list({ keyword: '标题' })
    expect(prisma.operationLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { summary: { contains: '标题' } },
            { targetTitle: { contains: '标题' } },
            { errorMessage: { contains: '标题' } },
          ],
        }),
        skip: 0,
        take: 20,
        orderBy: { createdAt: 'desc' },
      }),
    )
  })

  it('list dateTo 为纯日期时钳制到当日末，包含当日且不含次日', async () => {
    prisma.operationLog.findMany.mockResolvedValue([])
    prisma.operationLog.count.mockResolvedValue(0)
    await service.list({ dateTo: '2026-08-11' })
    const where = prisma.operationLog.findMany.mock.calls[0][0].where
    const lte = where.createdAt.lte as Date
    expect(lte.getTime()).toBeGreaterThanOrEqual(
      new Date('2026-08-11T12:00:00.000Z').getTime(),
    )
    expect(lte.getTime()).toBeLessThan(new Date('2026-08-12T00:00:00.000Z').getTime())
  })

  it('detail 按 id 返回记录并补全详情字段', async () => {
    prisma.operationLog.findUnique.mockResolvedValue(operationLogRecord)
    const result = await service.detail('log-1')
    expect(prisma.operationLog.findUnique).toHaveBeenCalledWith({
      where: { id: 'log-1' },
    })
    expect(result).toMatchObject({
      id: 'log-1',
      module: 'articles',
      action: 'update',
      method: 'PUT',
      path: '/api/articles/a-1',
      ip: '127.0.0.1',
    })
    expect(result.createdAt).toBe(createdAt.toISOString())
  })

  it('detail 不存在时抛 NotFoundException', async () => {
    prisma.operationLog.findUnique.mockResolvedValue(null)
    await expect(service.detail('nope')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('facets 由标签映射与静态目录推导', () => {
    const facets = service.facets()
    expect(facets.results).toEqual([
      { value: 'success', label: '成功' },
      { value: 'failed', label: '失败' },
      { value: 'partial_success', label: '部分成功' },
    ])
    expect(facets.actorTypes).toEqual([
      { value: 'user', label: '用户' },
      { value: 'system', label: '系统' },
      { value: 'ai', label: 'AI' },
      { value: 'scheduled_task', label: '定时任务' },
    ])
    expect(facets.modules).toEqual(
      expect.arrayContaining([
        { value: 'articles', label: expect.any(String) },
        { value: 'ai', label: expect.any(String) },
      ]),
    )
    expect(facets.actions).toEqual(
      expect.arrayContaining([
        { value: 'create', label: expect.any(String) },
        { value: 'test_model_connection', label: expect.any(String), module: 'models' },
        { value: 'summarize', label: expect.any(String), module: 'ai' },
      ]),
    )
  })
})
