import { Test, TestingModule } from '@nestjs/testing'
import { BadRequestException, NotFoundException } from '@nestjs/common'
import { ArticlesService } from './articles.service'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import { ArticleStatus } from '@vibe-scribe/shared'

const articleRecord = {
  id: 'article-1',
  title: '测试文章',
  topic: null,
  angle: null,
  summary: null,
  body: null,
  status: 'idea',
  tags: ['AI'],
  coverImageIds: [],
  archivedFromStatus: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  coverImages: [],
  materials: [],
  _count: { materials: 0 },
}

function createMockPrisma() {
  return {
    article: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  }
}

describe('ArticlesService', () => {
  let service: ArticlesService
  let prisma: ReturnType<typeof createMockPrisma>
  let operationLogs: { record: jest.Mock }

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ArticlesService,
        { provide: PrismaService, useValue: createMockPrisma() },
        { provide: OperationLogsService, useValue: { record: jest.fn() } },
      ],
    }).compile()

    service = module.get<ArticlesService>(ArticlesService)
    prisma = module.get(PrismaService)
    operationLogs = module.get(OperationLogsService)
  })

  it('create 全部为空抛 BadRequest', async () => {
    await expect(service.create({})).rejects.toBeInstanceOf(BadRequestException)
  })

  it('create 只填话题创建灵感文章', async () => {
    prisma.article.create.mockResolvedValue(articleRecord)
    const result = await service.create({ topic: 'AI 写作' })
    expect(prisma.article.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: ArticleStatus.Idea }),
      include: expect.anything(),
    })
    expect(result).toBeTruthy()
  })

  it('findPage 返回分页结果', async () => {
    prisma.article.findMany.mockResolvedValue([articleRecord])
    prisma.article.count.mockResolvedValue(1)
    const result = await service.findPage({ page: 1, pageSize: 10, status: ArticleStatus.Idea })
    expect(result.total).toBe(1)
    expect(result.items[0]).toMatchObject({ tags: ['AI'], referencedMaterialCount: 0 })
  })

  it('findOne 不存在抛 NotFound', async () => {
    prisma.article.findUnique.mockResolvedValue(null)
    await expect(service.findOne('nope')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('archive 记录归档前状态', async () => {
    prisma.article.findUnique.mockResolvedValue({ ...articleRecord, status: 'draft' })
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      status: 'archived',
      archivedFromStatus: 'draft',
    })
    const result = await service.archive('article-1')
    expect(result.status).toBe('archived')
    expect(prisma.article.update).toHaveBeenCalledWith({
      where: { id: 'article-1' },
      data: expect.objectContaining({
        status: 'archived',
        archivedFromStatus: 'draft',
      }),
      include: expect.anything(),
    })
  })

  it('restore 回归档前状态并清空归档标记', async () => {
    prisma.article.findUnique.mockResolvedValue({
      ...articleRecord,
      status: 'archived',
      archivedFromStatus: 'completed',
    })
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      status: 'completed',
      archivedFromStatus: null,
    })
    const result = await service.restore('article-1')
    expect(result.status).toBe('completed')
  })

  it('remove 删除文章', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    prisma.article.delete.mockResolvedValue(articleRecord)
    await expect(service.remove('article-1')).resolves.toEqual({ deleted: true })
  })

  it('create 成功时记录操作日志', async () => {
    prisma.article.create.mockResolvedValue(articleRecord)
    await service.create({ topic: 'AI 写作' })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'articles',
        action: 'create',
        targetType: 'article',
        targetId: 'article-1',
      }),
    )
  })

  it('archive 成功时记录操作日志', async () => {
    prisma.article.findUnique.mockResolvedValue({ ...articleRecord, status: 'draft' })
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      status: 'archived',
      archivedFromStatus: 'draft',
    })
    await service.archive('article-1')
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'articles',
        action: 'archive',
        targetType: 'article',
        targetId: 'article-1',
      }),
    )
  })

  it('restore 成功时记录操作日志', async () => {
    prisma.article.findUnique.mockResolvedValue({
      ...articleRecord,
      status: 'archived',
      archivedFromStatus: 'completed',
    })
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      status: 'completed',
      archivedFromStatus: null,
    })
    await service.restore('article-1')
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'articles',
        action: 'restore',
        targetType: 'article',
        targetId: 'article-1',
      }),
    )
  })

  it('remove 成功时记录操作日志', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    prisma.article.delete.mockResolvedValue(articleRecord)
    await service.remove('article-1')
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'articles',
        action: 'delete',
        targetType: 'article',
        targetId: 'article-1',
      }),
    )
  })

  it('update 成功时记录操作日志', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    prisma.article.update.mockResolvedValue(articleRecord)
    await service.update('article-1', { title: '新标题' })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'articles',
        action: 'update',
        targetType: 'article',
        targetId: 'article-1',
      }),
    )
  })
})
