import { Test, TestingModule } from '@nestjs/testing'
import { DashboardService } from './dashboard.service'
import { PrismaService } from '../../prisma/prisma.service'

const currentStrategy = {
  id: 'strategy-ai-office',
  name: 'AI 办公实测博主',
  audience: '职场人',
  angles: '趋势解读 / 痛点拆解',
}
const hotspots = [
  { id: 'h1', title: 'AI 写作实测', keyword: 'AI写作', keywords: ['AI写作'], heatScore: 90, summary: null, content: null, sourceId: null, sourceText: null, sourceUrl: null, collectedAt: null, status: 'active', createdAt: new Date(), updatedAt: new Date() },
  { id: 'h2', title: '会议纪要工具', keyword: '会议纪要', keywords: ['会议纪要'], heatScore: 40, summary: null, content: null, sourceId: null, sourceText: null, sourceUrl: null, collectedAt: null, status: 'active', createdAt: new Date(), updatedAt: new Date() },
]

function createMockPrisma() {
  const mock = {
    contentStrategy: { findFirst: jest.fn() },
    hotspot: { count: jest.fn(), findMany: jest.fn() },
    material: { count: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
    article: { count: jest.fn(), create: jest.fn() },
    articleMaterial: { upsert: jest.fn() },
    $transaction: jest.fn(),
  }
  mock.$transaction.mockImplementation((fn) => fn(mock))
  return mock
}

describe('DashboardService', () => {
  let service: DashboardService
  let prisma: ReturnType<typeof createMockPrisma>

  beforeEach(async () => {
    const mock = createMockPrisma()
    const module: TestingModule = await Test.createTestingModule({
      providers: [DashboardService, { provide: PrismaService, useValue: mock }],
    }).compile()

    service = module.get<DashboardService>(DashboardService)
    prisma = module.get(PrismaService)
  })

  it('summary 返回概览统计与推荐角度', async () => {
    prisma.contentStrategy.findFirst.mockResolvedValue(currentStrategy)
    prisma.hotspot.count.mockResolvedValue(6)
    prisma.material.count.mockResolvedValue(3)
    prisma.article.count.mockResolvedValue(5)
    prisma.hotspot.findMany.mockResolvedValue(hotspots)
    const result = await service.summary()
    expect(result.currentStrategyName).toBe('AI 办公实测博主')
    expect(result.hotspotCount).toBe(6)
    expect(result.materialCount).toBe(3)
    expect(result.recommendations.length).toBeGreaterThan(0)
    expect(result.recommendations[0].strategyName).toBe('AI 办公实测博主')
  })

  it('推荐包含原因、分数与来源热点', async () => {
    prisma.contentStrategy.findFirst.mockResolvedValue(currentStrategy)
    prisma.hotspot.findMany.mockResolvedValue(hotspots)
    const { items } = await service.refreshRecommendations({})
    expect(items.length).toBe(2)
    expect(items[0]).toMatchObject({
      id: 'opp-h1',
      hotspotId: 'h1',
      strategyId: 'strategy-ai-office',
      hotspotCount: 1,
    })
    expect(items[0].reason).toContain('热度')
  })

  it('startWriting 转素材并创建文章返回 articleId', async () => {
    prisma.hotspot.findUnique = jest.fn().mockResolvedValue(hotspots[0])
    prisma.material.findFirst.mockResolvedValue(null)
    prisma.material.create.mockResolvedValue({ id: 'new-mat' })
    prisma.article.create.mockResolvedValue({ id: 'new-article' })
    prisma.articleMaterial.upsert.mockResolvedValue({})
    const result = await service.startWriting('opp-h1')
    expect(result).toEqual({ articleId: 'new-article', materialIds: ['new-mat'] })
    expect(prisma.article.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ sourceMode: 'strategy_hotspot' }),
    })
  })
})
