import { Test, TestingModule } from '@nestjs/testing'
import { NotFoundException } from '@nestjs/common'
import { ContentStrategiesService } from './content-strategies.service'
import { PrismaService } from '../../prisma/prisma.service'
import type { CreateStrategyDto } from './dto/create-strategy.dto'

const strategyRecord = {
  id: 'strategy-1',
  name: 'AI 办公实测',
  industry: 'AI 工具',
  description: null,
  audience: '职场人',
  businessGoal: null,
  painPoints: null,
  angles: null,
  tone: null,
  status: 'active',
  isCurrent: false,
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
    $transaction: jest.fn(),
  }
  mock.$transaction.mockImplementation((fn) => fn(mock))
  return mock
}

describe('ContentStrategiesService', () => {
  let service: ContentStrategiesService
  let prisma: ReturnType<typeof createMockPrisma>

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContentStrategiesService,
        { provide: PrismaService, useValue: createMockPrisma() },
      ],
    }).compile()

    service = module.get<ContentStrategiesService>(ContentStrategiesService)
    prisma = module.get(PrismaService)
  })

  it('create 写入并返回记录', async () => {
    prisma.contentStrategy.create.mockResolvedValue(strategyRecord)
    const dto: CreateStrategyDto = {
      name: 'AI 办公实测',
      industry: 'AI 工具',
      audience: '职场人',
    }
    await expect(service.create(dto)).resolves.toEqual(strategyRecord)
    expect(prisma.contentStrategy.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ name: 'AI 办公实测' }),
    })
  })

  it('findPage 返回分页结果并按 keyword/status 过滤', async () => {
    prisma.contentStrategy.findMany.mockResolvedValue([strategyRecord])
    prisma.contentStrategy.count.mockResolvedValue(1)
    const result = await service.findPage({ page: 1, pageSize: 10, keyword: 'AI', status: 'active' })
    expect(result.total).toBe(1)
    expect(result.items).toHaveLength(1)
    expect(result.page).toBe(1)
    expect(result.pageSize).toBe(10)
    expect(prisma.contentStrategy.findMany).toHaveBeenCalled()
  })

  it('findOne 不存在时抛 NotFound', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(null)
    await expect(service.findOne('nope')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('update 返回更新后的记录', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.update.mockResolvedValue({
      ...strategyRecord,
      name: '新名字',
    })
    const result = await service.update('strategy-1', { name: '新名字' })
    expect(result.name).toBe('新名字')
  })

  it('remove 删除存在的记录', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.delete.mockResolvedValue(strategyRecord)
    await expect(service.remove('strategy-1')).resolves.toBeDefined()
  })

  it('remove 不存在时抛 NotFound', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(null)
    await expect(service.remove('nope')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('setCurrent 先取消全部再设置当前，返回 isCurrent=true', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.update.mockResolvedValue({ ...strategyRecord, isCurrent: true })
    prisma.contentStrategy.updateMany.mockResolvedValue({ count: 1 })
    const result = await service.setCurrent('strategy-1')
    expect(result.isCurrent).toBe(true)
    expect(prisma.contentStrategy.updateMany).toHaveBeenCalledWith({
      data: { isCurrent: false },
      where: { id: { not: 'strategy-1' } },
    })
  })

  it('enable 设置 status=active', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.update.mockResolvedValue({ ...strategyRecord, status: 'active' })
    const result = await service.setStatus('strategy-1', 'active')
    expect(result.status).toBe('active')
  })

  it('disable 设置 status=disabled', async () => {
    prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)
    prisma.contentStrategy.update.mockResolvedValue({ ...strategyRecord, status: 'disabled' })
    const result = await service.setStatus('strategy-1', 'disabled')
    expect(result.status).toBe('disabled')
  })
})
