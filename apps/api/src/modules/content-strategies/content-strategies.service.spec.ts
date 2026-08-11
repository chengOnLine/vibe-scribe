import { BadRequestException, NotFoundException } from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { ContentStrategiesService } from './content-strategies.service'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import type { CreateStrategyDto } from './dto/create-strategy.dto'

const strategyRecord = {
  id: 'strategy-1',
  name: 'AI 开发者热点行动指南',
  industry: 'AI 工具',
  description: null,
  audience: '初级开发者',
  businessGoal: null,
  painPoints: null,
  angles: null,
  tone: null,
  includeKeywords: null,
  excludeKeywords: null,
  relevanceMode: 'standard',
  status: 'active',
  isCurrent: false,
  platformStyles: [],
  createdAt: new Date(),
  updatedAt: new Date(),
}

function createMockPrisma() {
  const mock = {
    contentStrategy: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
    },
    strategyPlatformStyle: {
      deleteMany: jest.fn(),
      createMany: jest.fn().mockResolvedValue({ count: 3 }),
    },
    styleProfile: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'style-xhs', status: 'active', applicablePlatforms: ['xiaohongshu'] },
        { id: 'style-tt', status: 'active', applicablePlatforms: ['toutiao'] },
        { id: 'style-bjh', status: 'active', applicablePlatforms: ['baijiahao'] },
      ]),
    },
    $transaction: jest.fn(),
  }
  mock.$transaction.mockImplementation((fn) => fn(mock))
  return mock
}

describe('ContentStrategiesService', () => {
  let service: ContentStrategiesService
  let prisma: ReturnType<typeof createMockPrisma>
  let operationLogs: { record: jest.Mock }

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContentStrategiesService,
        { provide: PrismaService, useValue: createMockPrisma() },
        { provide: OperationLogsService, useValue: { record: jest.fn() } },
      ],
    }).compile()

    service = module.get<ContentStrategiesService>(ContentStrategiesService)
    prisma = module.get(PrismaService)
    operationLogs = module.get(OperationLogsService)
  })

  it('create writes and returns a strategy', async () => {
    prisma.contentStrategy.create.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    const dto: CreateStrategyDto = {
      name: 'AI 开发者热点行动指南',
      industry: 'AI 工具',
      audience: '初级开发者',
    }
    await expect(service.create(dto)).resolves.toEqual(strategyRecord)
    expect(prisma.contentStrategy.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ name: 'AI 开发者热点行动指南' }),
    })
  })

  it('create replaces platform style mappings in the same transaction', async () => {
    prisma.contentStrategy.create.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.findUnique.mockResolvedValue({
      ...strategyRecord,
      platformStyles: [
        { platform: 'xiaohongshu', styleId: 'style-xhs', style: { name: '小红书' } },
        { platform: 'toutiao', styleId: 'style-tt', style: { name: '头条号' } },
        { platform: 'baijiahao', styleId: 'style-bjh', style: { name: '百家号' } },
      ],
    })

    await service.create({
      name: 'AI 开发者热点行动指南',
      audience: '初级开发者',
      platformStyles: [
        { platform: 'xiaohongshu', styleId: 'style-xhs' },
        { platform: 'toutiao', styleId: 'style-tt' },
        { platform: 'baijiahao', styleId: 'style-bjh' },
      ],
    })

    expect(prisma.$transaction).toHaveBeenCalled()
    expect(prisma.strategyPlatformStyle.deleteMany).toHaveBeenCalledWith({
      where: { strategyId: 'strategy-1' },
    })
    expect(prisma.strategyPlatformStyle.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        {
          strategyId: 'strategy-1',
          platform: 'xiaohongshu',
          styleId: 'style-xhs',
        },
      ]),
    })
  })

  it('create normalizes recommendation boundary fields', async () => {
    prisma.contentStrategy.create.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.findUnique.mockResolvedValue({
      ...strategyRecord,
      includeKeywords: ['AI', 'Codex'],
      excludeKeywords: ['国际政治'],
      relevanceMode: 'strict',
    })

    const result = await service.create({
      name: 'AI 开发者策略',
      audience: '前端开发新手',
      includeKeywords: [' AI ', 'Codex', '', 'AI'],
      excludeKeywords: [' 国际政治 ', '', '国际政治'],
      relevanceMode: 'strict',
    } as any)

    expect(prisma.contentStrategy.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        includeKeywords: ['AI', 'Codex'],
        excludeKeywords: ['国际政治'],
        relevanceMode: 'strict',
      }),
    })
    expect(result).toMatchObject({
      includeKeywords: ['AI', 'Codex'],
      excludeKeywords: ['国际政治'],
      relevanceMode: 'strict',
    })
  })

  it('rejects a platform style that is not applicable to the selected platform', async () => {
    prisma.contentStrategy.create.mockResolvedValue(strategyRecord)
    prisma.styleProfile.findMany.mockResolvedValue([
      { id: 'style-tt', status: 'active', applicablePlatforms: ['toutiao'] },
    ])

    await expect(
      service.create({
        name: 'AI 开发者热点行动指南',
        audience: '初级开发者',
        platformStyles: [{ platform: 'xiaohongshu', styleId: 'style-tt' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it('rejects missing or disabled platform styles before deleting existing mappings', async () => {
    prisma.contentStrategy.create.mockResolvedValue(strategyRecord)
    prisma.styleProfile.findMany.mockResolvedValue([])

    await expect(
      service.create({
        name: 'AI 开发者热点行动指南',
        audience: '初级开发者',
        platformStyles: [{ platform: 'xiaohongshu', styleId: 'missing-style' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException)
    expect(prisma.strategyPlatformStyle.deleteMany).not.toHaveBeenCalled()
    expect(prisma.strategyPlatformStyle.createMany).not.toHaveBeenCalled()
  })

  it('findPage returns paged result and maps platform style names', async () => {
    prisma.contentStrategy.findMany.mockResolvedValue([
      {
        ...strategyRecord,
        platformStyles: [
          { platform: 'xiaohongshu', styleId: 'style-xhs', style: { name: '小红书' } },
        ],
      },
    ])
    prisma.contentStrategy.count.mockResolvedValue(1)
    const result = await service.findPage({
      page: 1,
      pageSize: 10,
      keyword: 'AI',
      status: 'active',
    })
    expect(result.total).toBe(1)
    expect(result.items).toEqual([
      expect.objectContaining({
        platformStyles: [
          { platform: 'xiaohongshu', styleId: 'style-xhs', styleName: '小红书' },
        ],
      }),
    ])
  })

  it('findOne throws NotFound when missing', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(null)
    await expect(service.findOne('nope')).rejects.toBeInstanceOf(
      NotFoundException,
    )
  })

  it('update returns the updated record', async () => {
    prisma.contentStrategy.findUnique
      .mockResolvedValueOnce(strategyRecord)
      .mockResolvedValueOnce({ ...strategyRecord, name: '新名字' })
    prisma.contentStrategy.update.mockResolvedValue({ ...strategyRecord, name: '新名字' })
    const result = await service.update('strategy-1', { name: '新名字' })
    expect(result.name).toBe('新名字')
  })

  it('update replaces and clears platform style mappings explicitly', async () => {
    prisma.styleProfile.findMany.mockResolvedValue([
      { id: 'style-tt', status: 'active', applicablePlatforms: ['toutiao'] },
    ])
    prisma.contentStrategy.findUnique
      .mockResolvedValueOnce(strategyRecord)
      .mockResolvedValueOnce({
        ...strategyRecord,
        platformStyles: [
          { platform: 'toutiao', styleId: 'style-tt', style: { name: '头条号' } },
        ],
      })
      .mockResolvedValueOnce(strategyRecord)
      .mockResolvedValueOnce({ ...strategyRecord, platformStyles: [] })
    prisma.contentStrategy.update.mockResolvedValue(strategyRecord)

    await service.update('strategy-1', {
      platformStyles: [{ platform: 'toutiao', styleId: 'style-tt' }],
    })
    expect(prisma.strategyPlatformStyle.deleteMany).toHaveBeenCalledWith({
      where: { strategyId: 'strategy-1' },
    })
    expect(prisma.strategyPlatformStyle.createMany).toHaveBeenCalledWith({
      data: [
        { strategyId: 'strategy-1', platform: 'toutiao', styleId: 'style-tt' },
      ],
    })

    await service.update('strategy-1', { platformStyles: [] })
    expect(prisma.strategyPlatformStyle.deleteMany).toHaveBeenCalledTimes(2)
    expect(prisma.strategyPlatformStyle.createMany).toHaveBeenCalledTimes(1)
  })

  it('update normalizes recommendation boundary fields', async () => {
    prisma.contentStrategy.findUnique
      .mockResolvedValueOnce(strategyRecord)
      .mockResolvedValueOnce({
        ...strategyRecord,
        includeKeywords: ['美妆', '护肤'],
        excludeKeywords: ['国际政治'],
        relevanceMode: 'loose',
      })
    prisma.contentStrategy.update.mockResolvedValue(strategyRecord)

    const result = await service.update('strategy-1', {
      includeKeywords: [' 美妆 ', '护肤', '美妆'],
      excludeKeywords: ['国际政治', ' '],
      relevanceMode: 'loose',
    } as any)

    expect(prisma.contentStrategy.update).toHaveBeenCalledWith({
      where: { id: 'strategy-1' },
      data: expect.objectContaining({
        includeKeywords: ['美妆', '护肤'],
        excludeKeywords: ['国际政治'],
        relevanceMode: 'loose',
      }),
    })
    expect(result).toMatchObject({
      includeKeywords: ['美妆', '护肤'],
      excludeKeywords: ['国际政治'],
      relevanceMode: 'loose',
    })
  })

  it('remove deletes an existing record', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.delete.mockResolvedValue(strategyRecord)
    await expect(service.remove('strategy-1')).resolves.toBeDefined()
  })

  it('remove throws NotFound when missing', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(null)
    await expect(service.remove('nope')).rejects.toBeInstanceOf(
      NotFoundException,
    )
  })

  it('setCurrent clears other current flags before setting this strategy current', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.update.mockResolvedValue({
      ...strategyRecord,
      isCurrent: true,
    })
    prisma.contentStrategy.updateMany.mockResolvedValue({ count: 1 })
    const result = await service.setCurrent('strategy-1')
    expect(result.isCurrent).toBe(true)
    expect(prisma.contentStrategy.updateMany).toHaveBeenCalledWith({
      data: { isCurrent: false },
      where: { id: { not: 'strategy-1' } },
    })
  })

  it('enable sets status=active', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.update.mockResolvedValue({
      ...strategyRecord,
      status: 'active',
    })
    const result = await service.setStatus('strategy-1', 'active')
    expect(result.status).toBe('active')
  })

  it('disable sets status=disabled', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.update.mockResolvedValue({
      ...strategyRecord,
      status: 'disabled',
    })
    const result = await service.setStatus('strategy-1', 'disabled')
    expect(result.status).toBe('disabled')
  })

  it('create records an operation log', async () => {
    prisma.contentStrategy.create.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    await service.create({
      name: 'AI 开发者热点行动指南',
      audience: '初级开发者',
    })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorType: 'user',
        module: 'content_strategies',
        action: 'create',
        targetType: 'content_strategy',
        targetId: 'strategy-1',
        summary: '创建内容策略：AI 开发者热点行动指南',
      }),
    )
  })

  it('setStatus enable records an enable log', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.update.mockResolvedValue({
      ...strategyRecord,
      status: 'active',
    })
    await service.setStatus('strategy-1', 'active')
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'enable',
        summary: '启用内容策略：AI 开发者热点行动指南',
      }),
    )
  })

  it('setStatus disable records a disable log', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.update.mockResolvedValue({
      ...strategyRecord,
      status: 'disabled',
    })
    await service.setStatus('strategy-1', 'disabled')
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'disable',
        summary: '停用内容策略：AI 开发者热点行动指南',
      }),
    )
  })

  it('update records platform style count in detail', async () => {
    prisma.styleProfile.findMany.mockResolvedValue([
      { id: 'style-xhs', status: 'active', applicablePlatforms: ['xiaohongshu'] },
    ])
    prisma.contentStrategy.findUnique
      .mockResolvedValueOnce(strategyRecord)
      .mockResolvedValueOnce({ ...strategyRecord, platformStyles: [] })
    prisma.contentStrategy.update.mockResolvedValue(strategyRecord)
    await service.update('strategy-1', {
      name: '新名字',
      platformStyles: [{ platform: 'xiaohongshu', styleId: 'style-xhs' }],
    })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'update',
        summary: '更新内容策略：AI 开发者热点行动指南',
        detail: { platformStyleCount: 1 },
      }),
    )
  })

  it('remove records a delete log', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.delete.mockResolvedValue(strategyRecord)
    await service.remove('strategy-1')
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'delete',
        summary: '删除内容策略：AI 开发者热点行动指南',
      }),
    )
  })

  it('setCurrent records a set_current_strategy log', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.update.mockResolvedValue({
      ...strategyRecord,
      isCurrent: true,
    })
    prisma.contentStrategy.updateMany.mockResolvedValue({ count: 1 })
    await service.setCurrent('strategy-1')
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'set_current_strategy',
        summary: '设为当前策略：AI 开发者热点行动指南',
      }),
    )
  })
})
