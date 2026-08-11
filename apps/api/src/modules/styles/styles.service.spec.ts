import { NotFoundException } from '@nestjs/common'
import { Test, TestingModule } from '@nestjs/testing'
import { StyleStatus } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import { StylesService } from './styles.service'

const styleRecord = {
  id: 'style-1',
  name: '清晰方法论',
  description: null,
  prompt: '请用克制清晰的语气写作',
  status: 'active',
  applicablePlatforms: [],
  createdAt: new Date(),
  updatedAt: new Date(),
}

function createMockPrisma() {
  const mock = {
    styleProfile: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn(),
  }
  return mock
}

describe('StylesService', () => {
  let service: StylesService
  let prisma: ReturnType<typeof createMockPrisma>
  let operationLogs: { record: jest.Mock }

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StylesService,
        { provide: PrismaService, useValue: createMockPrisma() },
        { provide: OperationLogsService, useValue: { record: jest.fn() } },
      ],
    }).compile()

    service = module.get<StylesService>(StylesService)
    prisma = module.get(PrismaService)
    operationLogs = module.get(OperationLogsService)
  })

  it('defaults create status to draft', async () => {
    prisma.styleProfile.create.mockResolvedValue({
      ...styleRecord,
      status: 'draft',
    })
    const result = await service.create({ name: '新风格', prompt: 'p' })
    expect(prisma.styleProfile.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: StyleStatus.Draft }),
    })
    expect(result.status).toBe('draft')
  })

  it('create persists applicable platforms and defaults old payloads to []', async () => {
    prisma.styleProfile.create.mockResolvedValue({
      ...styleRecord,
      applicablePlatforms: ['xiaohongshu'],
    })
    await service.create({
      name: '小红书开发者图文',
      prompt: '结论先行，短段落表达',
      applicablePlatforms: ['xiaohongshu'],
    })
    expect(prisma.styleProfile.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ applicablePlatforms: ['xiaohongshu'] }),
    })

    await service.create({ name: '通用风格', prompt: '保持清晰' })
    expect(prisma.styleProfile.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ applicablePlatforms: [] }),
    })
  })

  it('update preserves, clears, or replaces applicable platforms explicitly', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue(styleRecord)
    prisma.styleProfile.update.mockResolvedValue(styleRecord)

    await service.update('style-1', { name: '新名称' })
    expect(prisma.styleProfile.update).toHaveBeenLastCalledWith({
      where: { id: 'style-1' },
      data: { name: '新名称' },
    })

    await service.update('style-1', { applicablePlatforms: [] })
    expect(prisma.styleProfile.update).toHaveBeenLastCalledWith({
      where: { id: 'style-1' },
      data: { applicablePlatforms: [] },
    })

    await service.update('style-1', {
      applicablePlatforms: ['toutiao', 'baijiahao'],
    })
    expect(prisma.styleProfile.update).toHaveBeenLastCalledWith({
      where: { id: 'style-1' },
      data: { applicablePlatforms: ['toutiao', 'baijiahao'] },
    })
  })

  it('findPage returns paged result', async () => {
    prisma.styleProfile.findMany.mockResolvedValue([styleRecord])
    prisma.styleProfile.count.mockResolvedValue(1)
    const result = await service.findPage({ page: 1, pageSize: 10 })
    expect(result.total).toBe(1)
    expect(result.items).toHaveLength(1)
  })

  it('findOne throws NotFound when missing', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue(null)
    await expect(service.findOne('nope')).rejects.toBeInstanceOf(
      NotFoundException,
    )
  })

  it('setStatus can archive a style', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue(styleRecord)
    prisma.styleProfile.update.mockResolvedValue({
      ...styleRecord,
      status: 'archived',
    })
    const result = await service.setStatus('style-1', StyleStatus.Archived)
    expect(result.status).toBe('archived')
  })

  it('remove deletes an existing record', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue(styleRecord)
    prisma.styleProfile.delete.mockResolvedValue(styleRecord)
    await expect(service.remove('style-1')).resolves.toBeDefined()
  })

  it('create records an operation log', async () => {
    prisma.styleProfile.create.mockResolvedValue({
      ...styleRecord,
      name: '新风格',
    })
    await service.create({ name: '新风格', prompt: 'p' })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorType: 'user',
        module: 'styles',
        action: 'create',
        targetType: 'style',
        targetId: 'style-1',
        summary: '创建风格：新风格',
      }),
    )
  })

  it('setStatus enable records an enable log', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue(styleRecord)
    prisma.styleProfile.update.mockResolvedValue({
      ...styleRecord,
      status: 'active',
    })
    await service.setStatus('style-1', StyleStatus.Active)
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'enable',
        summary: '启用风格：清晰方法论',
      }),
    )
  })

  it('setStatus archive records an archive log', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue(styleRecord)
    prisma.styleProfile.update.mockResolvedValue({
      ...styleRecord,
      status: 'archived',
    })
    await service.setStatus('style-1', StyleStatus.Archived)
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'archive',
        summary: '归档风格：清晰方法论',
      }),
    )
  })

  it('update records an update log with the existing name', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue(styleRecord)
    prisma.styleProfile.update.mockResolvedValue(styleRecord)
    await service.update('style-1', { name: '新名称' })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'update',
        targetTitle: '清晰方法论',
        summary: '更新风格：清晰方法论',
      }),
    )
  })
})
