import { Test, TestingModule } from '@nestjs/testing'
import { NotFoundException } from '@nestjs/common'
import { SourcesService } from './sources.service'
import { PrismaService } from '../../prisma/prisma.service'

const sourceRecord = {
  id: 'source-1',
  name: '少数派',
  status: 'active',
  type: 'blog',
  url: 'https://sspai.com',
  reliability: 'high',
  description: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

function createMockPrisma() {
  return {
    sourceConfig: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
  }
}

describe('SourcesService', () => {
  let service: SourcesService
  let prisma: ReturnType<typeof createMockPrisma>

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [SourcesService, { provide: PrismaService, useValue: createMockPrisma() }],
    }).compile()

    service = module.get<SourcesService>(SourcesService)
    prisma = module.get(PrismaService)
  })

  it('create 写入并返回', async () => {
    prisma.sourceConfig.create.mockResolvedValue(sourceRecord)
    const result = await service.create({
      name: '少数派',
      status: 'active',
      type: 'blog',
    })
    expect(result.id).toBe('source-1')
    expect(prisma.sourceConfig.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ name: '少数派', status: 'active', type: 'blog' }),
    })
  })

  it('findPage 按 status/type 过滤', async () => {
    prisma.sourceConfig.findMany.mockResolvedValue([sourceRecord])
    prisma.sourceConfig.count.mockResolvedValue(1)
    const result = await service.findPage({ page: 1, pageSize: 10, status: 'active', type: 'blog' })
    expect(result.total).toBe(1)
  })

  it('findOne 不存在抛 NotFound', async () => {
    prisma.sourceConfig.findUnique.mockResolvedValue(null)
    await expect(service.findOne('nope')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('setStatus 更新启停', async () => {
    prisma.sourceConfig.findUnique.mockResolvedValue(sourceRecord)
    prisma.sourceConfig.update.mockResolvedValue({ ...sourceRecord, status: 'disabled' })
    const result = await service.setStatus('source-1', 'disabled')
    expect(result.status).toBe('disabled')
  })
})
