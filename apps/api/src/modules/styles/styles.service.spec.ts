import { Test, TestingModule } from '@nestjs/testing'
import { NotFoundException } from '@nestjs/common'
import { StylesService } from './styles.service'
import { PrismaService } from '../../prisma/prisma.service'
import { StyleStatus } from '@vibe-scribe/shared'

const styleRecord = {
  id: 'style-1',
  name: '清晰方法论',
  description: null,
  prompt: '请用克制清晰的语气写作',
  status: 'active',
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

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StylesService,
        { provide: PrismaService, useValue: createMockPrisma() },
      ],
    }).compile()

    service = module.get<StylesService>(StylesService)
    prisma = module.get(PrismaService)
  })

  it('create 默认状态为 draft', async () => {
    prisma.styleProfile.create.mockResolvedValue({ ...styleRecord, status: 'draft' })
    const result = await service.create({ name: '新风格', prompt: 'p' })
    expect(prisma.styleProfile.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: StyleStatus.Draft }),
    })
    expect(result.status).toBe('draft')
  })

  it('findPage 返回分页结果', async () => {
    prisma.styleProfile.findMany.mockResolvedValue([styleRecord])
    prisma.styleProfile.count.mockResolvedValue(1)
    const result = await service.findPage({ page: 1, pageSize: 10 })
    expect(result.total).toBe(1)
    expect(result.items).toHaveLength(1)
  })

  it('findOne 不存在抛 NotFound', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue(null)
    await expect(service.findOne('nope')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('setStatus(archive) 设置 archived', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue(styleRecord)
    prisma.styleProfile.update.mockResolvedValue({ ...styleRecord, status: 'archived' })
    const result = await service.setStatus('style-1', StyleStatus.Archived)
    expect(result.status).toBe('archived')
  })

  it('remove 删除存在记录', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue(styleRecord)
    prisma.styleProfile.delete.mockResolvedValue(styleRecord)
    await expect(service.remove('style-1')).resolves.toBeDefined()
  })
})
