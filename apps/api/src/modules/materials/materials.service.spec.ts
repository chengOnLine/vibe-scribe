import { Test, TestingModule } from '@nestjs/testing'
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { MaterialsService } from './materials.service'
import { PrismaService } from '../../prisma/prisma.service'
import { MaterialType } from '@vibe-scribe/shared'

const materialRecord = {
  id: 'material-1',
  type: 'article',
  title: '实测报告',
  keyword: 'AI',
  keywords: ['AI', '实测'],
  body: '正文',
  sourceType: 'manual_upload',
  status: 'active',
  createdAt: new Date(),
  updatedAt: new Date(),
  files: [],
  _count: { articles: 0 },
}

function createMockPrisma() {
  const mock = {
    material: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    mediaFile: { updateMany: jest.fn() },
    article: {
      create: jest.fn(),
      findUnique: jest.fn(),
    },
    articleMaterial: { upsert: jest.fn() },
    $transaction: jest.fn(),
  }
  mock.$transaction.mockImplementation((fn) => fn(mock))
  return mock
}

describe('MaterialsService', () => {
  let service: MaterialsService
  let prisma: ReturnType<typeof createMockPrisma>

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [MaterialsService, { provide: PrismaService, useValue: createMockPrisma() }],
    }).compile()

    service = module.get<MaterialsService>(MaterialsService)
    prisma = module.get(PrismaService)
  })

  it('createArticleMaterial 无关键字抛 BadRequest', async () => {
    await expect(
      service.createArticleMaterial({ title: 't', body: 'b', keywords: [] }),
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it('createArticleMaterial 写入并生成 keyword（取首个）', async () => {
    prisma.material.create.mockResolvedValue(materialRecord)
    const result = await service.createArticleMaterial({
      title: '实测报告',
      body: '正文',
      keywords: ['AI', 'AI'],
    })
    expect(prisma.material.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: MaterialType.Article,
        keyword: 'AI',
        keywords: ['AI'],
      }),
      include: expect.anything(),
    })
    expect(result).toBeTruthy()
  })

  it('createMediaPack 无文件抛 BadRequest', async () => {
    await expect(
      service.createMediaPack({ title: 'p', mediaFileIds: [], keywords: ['k'] }),
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it('createMediaPack 创建媒体包并关联文件', async () => {
    prisma.material.create.mockResolvedValue({ ...materialRecord, id: 'pack-1', type: 'media_pack' })
    prisma.material.findUniqueOrThrow.mockResolvedValue({ ...materialRecord, id: 'pack-1', type: 'media_pack' })
    const result = await service.createMediaPack({
      title: '截图包',
      keywords: ['截图'],
      mediaFileIds: ['f1', 'f2'],
    })
    expect(prisma.mediaFile.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['f1', 'f2'] } },
      data: { materialId: 'pack-1' },
    })
    expect(result).toBeTruthy()
  })

  it('remove 被引用时抛 Conflict', async () => {
    prisma.material.findUnique.mockResolvedValue({
      ...materialRecord,
      articles: [{ article: { id: 'a1', title: '文章1' } }],
    })
    await expect(service.remove('material-1')).rejects.toBeInstanceOf(ConflictException)
  })

  it('remove 未被引用时删除', async () => {
    prisma.material.findUnique.mockResolvedValue({ ...materialRecord, articles: [] })
    prisma.material.delete.mockResolvedValue(materialRecord)
    await expect(service.remove('material-1')).resolves.toEqual({ deleted: true })
  })

  it('citeToWorkbench 无 articleId 时创建新文章', async () => {
    prisma.material.findUnique.mockResolvedValue(materialRecord)
    prisma.article.create.mockResolvedValue({ id: 'new-article' })
    prisma.articleMaterial.upsert.mockResolvedValue({})
    const result = await service.citeToWorkbench('material-1', {})
    expect(result).toEqual({ articleId: 'new-article', materialId: 'material-1' })
    expect(prisma.article.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: 'idea' }),
    })
  })

  it('citeToWorkbench 有 articleId 时建立引用', async () => {
    prisma.material.findUnique.mockResolvedValue(materialRecord)
    prisma.article.findUnique.mockResolvedValue({ id: 'a1' })
    prisma.articleMaterial.upsert.mockResolvedValue({})
    const result = await service.citeToWorkbench('material-1', { articleId: 'a1' })
    expect(result.articleId).toBe('a1')
    expect(prisma.article.create).not.toHaveBeenCalled()
  })

  it('findPage 返回分页并含引用计数', async () => {
    prisma.material.findMany.mockResolvedValue([materialRecord])
    prisma.material.count.mockResolvedValue(1)
    const result = await service.findPage({ page: 1, pageSize: 10, type: MaterialType.Article })
    expect(result.total).toBe(1)
    expect(result.items[0]).toMatchObject({ referencedCount: 0, keywords: ['AI', '实测'] })
  })

  it('findOne 不存在抛 NotFound', async () => {
    prisma.material.findUnique.mockResolvedValue(null)
    await expect(service.findOne('nope')).rejects.toBeInstanceOf(NotFoundException)
  })
})
