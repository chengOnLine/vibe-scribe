import { Test, TestingModule } from '@nestjs/testing'
import { OperationActorType } from '@vibe-scribe/shared'
import { AIService } from '../ai/ai.service'
import { HotspotsService } from '../hotspots/hotspots.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import { PrismaService } from '../../prisma/prisma.service'
import { DashboardService } from './dashboard.service'

const currentStrategy = {
  id: 'strategy-dev-ai',
  name: 'AI 开发者热点行动指南',
  industry: '软件与互联网',
  description: '帮助开发者判断 AI 工具是否值得采用',
  audience: '初级开发者',
  businessGoal: '建立专业影响力',
  painPoints: '工具变化快，缺少低成本验证方法',
  angles: '开发者影响 / 可执行实验',
  tone: '专业、清晰、可执行',
  includeKeywords: ['Claude Code', 'AI 代理', 'Codex', 'Cursor'],
  excludeKeywords: ['国际政治'],
  relevanceMode: 'standard',
  isCurrent: true,
  status: 'active',
}

const hotspots = [
  {
    id: 'h1',
    title: 'Claude Code 发布新能力',
    keyword: 'Claude Code',
    keywords: ['Claude Code'],
    heatScore: 90,
    summary: 'Claude Code 新能力摘要',
    content: null,
    sourceId: 'source-1',
    sourceText: '掘金',
    sourceUrl: 'https://juejin.cn/post/1',
    collectedAt: '2026-08-11T00:00:00.000Z',
    status: 'active',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'h2',
    title: '前端团队开始用 AI 代理',
    keyword: 'AI 代理',
    keywords: ['AI 代理'],
    heatScore: 80,
    summary: 'AI 代理进入前端团队',
    content: null,
    sourceId: 'source-2',
    sourceText: '36氪',
    sourceUrl: 'https://36kr.com/p/1',
    collectedAt: '2026-08-11T00:00:00.000Z',
    status: 'active',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
]

const unrelatedHotspot = {
  id: 'politics-1',
  title: '伊朗媒体发布伊朗最高领袖视频',
  keyword: '伊朗',
  keywords: ['伊朗', '最高领袖', '视频'],
  heatScore: 99,
  summary: '国际政治新闻，媒体发布相关视频',
  content: null,
  sourceId: 'source-3',
  sourceText: '36氪',
  sourceUrl: 'https://36kr.com/p/politics',
  collectedAt: '2026-08-11T00:00:00.000Z',
  status: 'active',
  createdAt: new Date(),
  updatedAt: new Date(),
}

const beautyHotspot = {
  id: 'beauty-1',
  title: '秋冬玻尿酸精华用法突然火了',
  keyword: '玻尿酸',
  keywords: ['玻尿酸', '精华', '秋冬'],
  heatScore: 88,
  summary: '博主讨论秋冬精华的使用方法',
  content: null,
  sourceId: 'source-4',
  sourceText: '小红书',
  sourceUrl: 'https://example.com/beauty',
  collectedAt: '2026-08-11T00:00:00.000Z',
  status: 'active',
  createdAt: new Date(),
  updatedAt: new Date(),
}

const developerOnlyHotspot = {
  id: 'dev-only-1',
  title: 'Codex 插件开发实践',
  keyword: 'Codex',
  keywords: ['Codex', '插件', '开发'],
  heatScore: 99,
  summary: '开发者讨论 AI 编程工具链',
  content: null,
  sourceId: 'source-5',
  sourceText: '掘金',
  sourceUrl: 'https://juejin.cn/post/dev-only',
  collectedAt: '2026-08-11T00:00:00.000Z',
  status: 'active',
  createdAt: new Date(),
  updatedAt: new Date(),
}

const excludedBeautyHotspot = {
  id: 'excluded-beauty-1',
  title: 'Codex 玻尿酸内容模板突然刷屏',
  keyword: '玻尿酸',
  keywords: ['玻尿酸', 'Codex'],
  heatScore: 98,
  summary: '命中护肤，但也命中策略排除词 Codex',
  content: null,
  sourceId: 'source-6',
  sourceText: '小红书',
  sourceUrl: 'https://example.com/excluded-beauty',
  collectedAt: '2026-08-11T00:00:00.000Z',
  status: 'active',
  createdAt: new Date(),
  updatedAt: new Date(),
}

function createMockPrisma() {
  const mock = {
    contentStrategy: { findFirst: jest.fn() },
    hotspot: { count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
    creationOpportunity: {
      create: jest.fn(),
      deleteMany: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    material: { count: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
    article: { count: jest.fn(), create: jest.fn(), findUnique: jest.fn() },
    articleMaterial: { upsert: jest.fn() },
    articleVariant: { createMany: jest.fn() },
    $transaction: jest.fn(),
  }
  mock.$transaction.mockImplementation((fn) => fn(mock))
  return mock
}

describe('DashboardService', () => {
  let service: DashboardService
  let prisma: ReturnType<typeof createMockPrisma>
  let ai: { recommendStructuredOpportunities: jest.Mock }
  let hotspotsService: { collect: jest.Mock }
  let operationLogs: { record: jest.Mock }

  beforeEach(async () => {
    const mock = createMockPrisma()
    ai = {
      recommendStructuredOpportunities: jest.fn().mockResolvedValue({
        degraded: false,
        warnings: [],
        items: [
          {
            title: 'AI 编程热点怎么影响前端新手',
            angle: '从一个小实验判断是否值得跟进',
            reason: '两个热点都指向 AI 编程工作流变化',
            score: 88,
            hotspots: [
              { hotspotId: 'h1', role: 'primary', relevanceScore: 95 },
              { hotspotId: 'h2', role: 'context', relevanceScore: 75 },
            ],
          },
        ],
      }),
    }
    hotspotsService = { collect: jest.fn().mockResolvedValue({ collectedCount: 0 }) }
    operationLogs = { record: jest.fn() }

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: PrismaService, useValue: mock },
        { provide: AIService, useValue: ai },
        { provide: HotspotsService, useValue: hotspotsService },
        { provide: OperationLogsService, useValue: operationLogs },
      ],
    }).compile()

    service = module.get<DashboardService>(DashboardService)
    prisma = module.get(PrismaService)
  })

  it('summary returns overview stats and existing recommendations', async () => {
    prisma.contentStrategy.findFirst.mockResolvedValue(currentStrategy)
    prisma.hotspot.count.mockResolvedValue(6)
    prisma.material.count.mockResolvedValue(3)
    prisma.article.count.mockResolvedValue(5)
    prisma.creationOpportunity.findMany.mockResolvedValue([])
    prisma.hotspot.findMany.mockResolvedValue(hotspots)

    const result = await service.summary()

    expect(result.currentStrategyName).toBe('AI 开发者热点行动指南')
    expect(result.hotspotCount).toBe(6)
    expect(result.materialCount).toBe(3)
    expect(result.recommendations.length).toBeGreaterThan(0)
    expect(result.recommendations[0].strategyName).toBe(currentStrategy.name)
  })

  it('summary only loads five recommendations for the current strategy', async () => {
    prisma.contentStrategy.findFirst.mockResolvedValue(currentStrategy)
    prisma.hotspot.count.mockResolvedValue(6)
    prisma.material.count.mockResolvedValue(3)
    prisma.article.count.mockResolvedValue(5)
    prisma.creationOpportunity.findMany.mockResolvedValue(
      Array.from({ length: 5 }, (_, index) => ({
        id: `opportunity-${index + 1}`,
        batchId: 'latest-batch',
        title: `recommendation ${index + 1}`,
        angle: 'developer angle',
        reason: 'matches current strategy',
        score: 80,
        verificationStatus: 'verified',
        degraded: false,
        strategyId: currentStrategy.id,
        warnings: [],
        createdAt: new Date('2026-08-11T00:00:00.000Z'),
        hotspots: [
          {
            hotspotId: 'h1',
            role: 'primary',
            relevanceScore: 90,
            hotspot: hotspots[0],
          },
        ],
        strategy: currentStrategy,
      })),
    )

    const result = await service.summary()

    expect(prisma.creationOpportunity.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { strategyId: currentStrategy.id },
        take: 5,
      }),
    )
    expect(result.recommendations).toHaveLength(5)
  })

  it('refreshRecommendations persists AI opportunities with multiple hotspot evidence', async () => {
    prisma.contentStrategy.findFirst.mockResolvedValue(currentStrategy)
    prisma.hotspot.findMany.mockResolvedValue(hotspots)
    prisma.creationOpportunity.create.mockResolvedValue({
      id: '18531e1f-59fc-42d1-82ff-387ae7643ff0',
      batchId: 'batch-1',
      title: 'AI 编程热点怎么影响前端新手',
      angle: '从一个小实验判断是否值得跟进',
      reason: '两个热点都指向 AI 编程工作流变化',
      score: 88,
      verificationStatus: 'verified',
      degraded: false,
      strategyId: currentStrategy.id,
      warnings: [],
      createdAt: new Date('2026-08-11T00:00:00.000Z'),
      hotspots: [
        { hotspotId: 'h1', role: 'primary', relevanceScore: 95, hotspot: hotspots[0] },
        { hotspotId: 'h2', role: 'context', relevanceScore: 75, hotspot: hotspots[1] },
      ],
      strategy: currentStrategy,
    })

    const { items } = await service.refreshRecommendations({ limit: 3 })

    expect(ai.recommendStructuredOpportunities).toHaveBeenCalledWith(
      expect.objectContaining({
        strategy: expect.objectContaining({
          id: currentStrategy.id,
          name: currentStrategy.name,
          industry: currentStrategy.industry,
          description: currentStrategy.description,
          audience: currentStrategy.audience,
          businessGoal: currentStrategy.businessGoal,
          painPoints: currentStrategy.painPoints,
          angles: currentStrategy.angles,
          tone: currentStrategy.tone,
          includeKeywords: currentStrategy.includeKeywords,
          excludeKeywords: currentStrategy.excludeKeywords,
          relevanceMode: currentStrategy.relevanceMode,
        }),
        hotspots: expect.arrayContaining([
          expect.objectContaining({
            id: 'h1',
            title: 'Claude Code 发布新能力',
            keyword: 'Claude Code',
            keywords: ['Claude Code'],
            summary: 'Claude Code 新能力摘要',
            sourceText: '掘金',
            heatScore: 90,
            collectedAt: '2026-08-11T00:00:00.000Z',
          }),
        ]),
      }),
    )
    const firstAiHotspot = ai.recommendStructuredOpportunities.mock.calls[0][0].hotspots[0]
    expect(firstAiHotspot).not.toHaveProperty('content')
    expect(firstAiHotspot).not.toHaveProperty('sourceUrl')
    expect(prisma.creationOpportunity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        strategyId: currentStrategy.id,
        hotspots: {
          createMany: {
            data: expect.arrayContaining([
              { hotspotId: 'h1', role: 'primary', relevanceScore: 95 },
              { hotspotId: 'h2', role: 'context', relevanceScore: 75 },
            ]),
          },
        },
      }),
      include: expect.any(Object),
    })
    expect(items[0]).toMatchObject({
      id: '18531e1f-59fc-42d1-82ff-387ae7643ff0',
      verificationStatus: 'verified',
      hotspotCount: 2,
      hotspots: [
        expect.objectContaining({ id: 'h1', role: 'primary' }),
        expect.objectContaining({ id: 'h2', role: 'context' }),
      ],
    })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'dashboard',
        action: 'refresh_recommendations',
        targetType: 'recommendation',
        metadata: expect.objectContaining({ generatedCount: 1, degradedCount: 0 }),
        summary: '刷新推荐：生成 1 条',
      }),
    )
  })

  it('refreshRecommendations loads 200 candidates and sends at most 50 with source diversity', async () => {
    const candidateHotspots = Array.from({ length: 100 }, (_, index) => {
      const firstSource = index < 60
      return {
        id: `candidate-${index + 1}`,
        title: `Codex 热点 ${index + 1}`,
        keyword: 'Codex',
        keywords: ['Codex'],
        heatScore: 100 - index,
        summary: `Codex 热点摘要 ${index + 1}`,
        content: null,
        sourceId: firstSource ? 'source-1' : 'source-2',
        sourceText: firstSource ? '来源一' : '来源二',
        sourceUrl: `https://example.com/${index + 1}`,
        collectedAt: '2026-08-18T00:00:00.000Z',
        status: 'active',
        createdAt: new Date(2026, 7, 18, 0, 0, 100 - index),
        updatedAt: new Date(),
      }
    })
    prisma.contentStrategy.findFirst.mockResolvedValue(currentStrategy)
    prisma.hotspot.findMany.mockResolvedValue(candidateHotspots)

    await service.refreshRecommendations({ limit: 5 })

    expect(prisma.hotspot.findMany).toHaveBeenCalledWith({
      where: { status: 'active' },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })
    const aiInput = ai.recommendStructuredOpportunities.mock.calls[0][0]
    expect(aiInput.hotspots).toHaveLength(50)
    expect(
      aiInput.hotspots.filter((item: any) => item.sourceText === '来源一'),
    ).toHaveLength(30)
    expect(
      aiInput.hotspots.filter((item: any) => item.sourceText === '来源二'),
    ).toHaveLength(20)
    expect(hotspotsService.collect).not.toHaveBeenCalled()
  })

  it('refreshRecommendations collects when fewer than 30 relevant hotspots remain', async () => {
    const candidateHotspots = Array.from({ length: 29 }, (_, index) => ({
      ...hotspots[index % hotspots.length],
      id: `relevant-${index + 1}`,
      title: `Codex 相关热点 ${index + 1}`,
      sourceId: `source-${(index % 2) + 1}`,
      sourceText: `来源${(index % 2) + 1}`,
    }))
    prisma.contentStrategy.findFirst.mockResolvedValue(currentStrategy)
    prisma.hotspot.findMany.mockResolvedValue(candidateHotspots)
    ai.recommendStructuredOpportunities.mockResolvedValueOnce({
      degraded: false,
      warnings: [],
      items: [],
    })

    await service.refreshRecommendations({ limit: 5 })

    expect(hotspotsService.collect).toHaveBeenCalledWith(
      {},
      { skipEnrich: true, actorType: OperationActorType.System },
    )
  })

  it('refreshRecommendations prefers newer hotspots when relevance and heat are equal', async () => {
    const candidateHotspots = Array.from({ length: 30 }, (_, index) => ({
      ...hotspots[index % hotspots.length],
      id: `dated-${index + 1}`,
      title: `Codex 同分热点 ${index + 1}`,
      keyword: 'Codex',
      keywords: ['Codex'],
      summary: 'Codex 同分摘要',
      heatScore: index < 2 ? 100 : 90 - index,
      sourceId: `source-${(index % 2) + 1}`,
      sourceText: `来源${(index % 2) + 1}`,
      createdAt:
        index === 0
          ? new Date('2026-08-17T00:00:00.000Z')
          : index === 1
            ? new Date('2026-08-18T00:00:00.000Z')
            : new Date('2026-08-16T00:00:00.000Z'),
    }))
    prisma.contentStrategy.findFirst.mockResolvedValue(currentStrategy)
    prisma.hotspot.findMany.mockResolvedValue(candidateHotspots)
    ai.recommendStructuredOpportunities.mockResolvedValueOnce({
      degraded: false,
      warnings: [],
      items: [],
    })

    await service.refreshRecommendations({ limit: 5 })

    const aiInput = ai.recommendStructuredOpportunities.mock.calls[0][0]
    expect(aiInput.hotspots[0].id).toBe('dated-2')
    expect(aiInput.hotspots[1].id).toBe('dated-1')
  })

  it('refreshRecommendations resets old recommendations and caps AI output to five', async () => {
    prisma.contentStrategy.findFirst.mockResolvedValue(currentStrategy)
    prisma.hotspot.findMany.mockResolvedValue(hotspots)
    prisma.creationOpportunity.create.mockResolvedValue({
      id: 'limited-opportunity',
      batchId: 'batch-1',
      title: 'AI coding topic',
      angle: 'developer angle',
      reason: 'matches current strategy',
      score: 88,
      verificationStatus: 'verified',
      degraded: false,
      strategyId: currentStrategy.id,
      warnings: [],
      createdAt: new Date('2026-08-11T00:00:00.000Z'),
      hotspots: [
        { hotspotId: 'h1', role: 'primary', relevanceScore: 95, hotspot: hotspots[0] },
      ],
      strategy: currentStrategy,
    })

    await service.refreshRecommendations({ limit: 20 })

    expect(prisma.creationOpportunity.deleteMany).toHaveBeenCalledWith({
      where: { strategyId: currentStrategy.id },
    })
    expect(ai.recommendStructuredOpportunities).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 5 }),
    )
  })

  it('refreshRecommendations filters unrelated high-heat hotspots before asking AI', async () => {
    prisma.contentStrategy.findFirst.mockResolvedValue({
      ...currentStrategy,
      name: 'AI 开发者热点行动指南',
      audience: '前端开发新手',
      angles: 'AI 编程工具 / Vibe Coding / 前端工作流',
    })
    prisma.hotspot.findMany.mockResolvedValue([unrelatedHotspot, ...hotspots])
    prisma.creationOpportunity.create.mockResolvedValue({
      id: '18531e1f-59fc-42d1-82ff-387ae7643ff0',
      batchId: 'batch-1',
      title: 'Cursor 转 Codex 后前端新手该怎么选',
      angle: '用一个小实验比较两种 AI 编程工作流',
      reason: '热点来自开发者工具链，符合当前策略',
      score: 88,
      verificationStatus: 'verified',
      degraded: false,
      strategyId: currentStrategy.id,
      warnings: [],
      createdAt: new Date('2026-08-11T00:00:00.000Z'),
      hotspots: [
        { hotspotId: 'h1', role: 'primary', relevanceScore: 95, hotspot: hotspots[0] },
      ],
      strategy: currentStrategy,
    })

    await service.refreshRecommendations({ limit: 3 })

    const aiInput = ai.recommendStructuredOpportunities.mock.calls[0][0]
    expect(aiInput.hotspots).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'h1' })]),
    )
    expect(aiInput.hotspots).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'politics-1' })]),
    )
  })

  it('refreshRecommendations follows configured strategy keywords instead of hardcoded developer terms', async () => {
    prisma.contentStrategy.findFirst.mockResolvedValue({
      id: 'strategy-beauty',
      name: '小红书护肤新手策略',
      industry: '美妆',
      audience: '护肤新手',
      angles: '产品选择',
      includeKeywords: ['玻尿酸'],
      excludeKeywords: ['Codex'],
      relevanceMode: 'strict',
    })
    prisma.hotspot.findMany.mockResolvedValue([
      excludedBeautyHotspot,
      unrelatedHotspot,
      beautyHotspot,
    ])
    ai.recommendStructuredOpportunities.mockResolvedValueOnce({
      degraded: false,
      warnings: [],
      items: [
        {
          title: '敏感肌秋冬护肤流程怎么做',
          angle: '从新手避坑角度拆护肤流程',
          reason: '热点命中护肤和敏感肌',
          score: 88,
          hotspots: [{ hotspotId: 'beauty-1', role: 'primary', relevanceScore: 95 }],
        },
      ],
    })
    prisma.creationOpportunity.create.mockResolvedValue({
      id: 'beauty-opportunity',
      batchId: 'batch-1',
      title: '敏感肌秋冬护肤流程怎么做',
      angle: '从新手避坑角度拆护肤流程',
      reason: '热点命中护肤和敏感肌',
      score: 88,
      verificationStatus: 'verified',
      degraded: false,
      strategyId: 'strategy-beauty',
      warnings: [],
      createdAt: new Date('2026-08-11T00:00:00.000Z'),
      hotspots: [
        {
          hotspotId: 'beauty-1',
          role: 'primary',
          relevanceScore: 95,
          hotspot: beautyHotspot,
        },
      ],
      strategy: { id: 'strategy-beauty', name: '小红书护肤新手策略' },
    })

    await service.refreshRecommendations({ limit: 3 })

    const aiInput = ai.recommendStructuredOpportunities.mock.calls[0][0]
    expect(aiInput.hotspots).toEqual([
      expect.objectContaining({ id: 'beauty-1' }),
    ])
  })

  it('refreshRecommendations 无可用热点时记录 0 条刷新日志', async () => {
    prisma.contentStrategy.findFirst.mockResolvedValue(currentStrategy)
    prisma.hotspot.findMany.mockResolvedValue([])

    const result = await service.refreshRecommendations({ limit: 3 })

    expect(result.items).toEqual([])
    expect(prisma.creationOpportunity.deleteMany).toHaveBeenCalledWith({
      where: { strategyId: currentStrategy.id },
    })
    // 热点不足时系统自动补采，actorType 记录为 system（非用户手动操作）
    expect(hotspotsService.collect).toHaveBeenCalledWith(
      {},
      { skipEnrich: true, actorType: OperationActorType.System },
    )
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'dashboard',
        action: 'refresh_recommendations',
        targetType: 'recommendation',
        metadata: expect.objectContaining({ generatedCount: 0 }),
        summary: '刷新推荐：无可用热点',
      }),
    )
  })

  it('startWriting converts a legacy recommendation into material and article', async () => {
    prisma.hotspot.findUnique.mockResolvedValue(hotspots[0])
    prisma.material.findFirst.mockResolvedValue(null)
    prisma.material.create.mockResolvedValue({ id: 'new-mat' })
    prisma.article.create.mockResolvedValue({ id: 'new-article' })
    prisma.articleMaterial.upsert.mockResolvedValue({})

    const result = await service.startWriting('opp-h1')

    expect(result).toEqual({
      articleId: 'new-article',
      materialIds: ['new-mat'],
      reused: false,
    })
    expect(prisma.article.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ sourceMode: 'strategy_hotspot' }),
    })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'dashboard',
        action: 'start_writing_from_recommendation',
        targetType: 'recommendation',
        targetId: 'opp-h1',
        metadata: expect.objectContaining({ articleId: 'new-article', materialIds: ['new-mat'] }),
        summary: '从推荐开始创作',
      }),
    )
  })

  it('startWriting legacy 命中已有素材时返回 reused: true（不重复创建）', async () => {
    prisma.hotspot.findUnique.mockResolvedValue(hotspots[0])
    prisma.material.findFirst.mockResolvedValue({ id: 'existing-mat' })
    prisma.article.create.mockResolvedValue({ id: 'article-1' })
    prisma.articleMaterial.upsert.mockResolvedValue({})

    const result = await service.startWriting('opp-h1')

    expect(prisma.material.create).not.toHaveBeenCalled()
    expect(result).toEqual({
      articleId: 'article-1',
      materialIds: ['existing-mat'],
      reused: true,
    })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'dashboard',
        action: 'start_writing_from_recommendation',
        targetId: 'opp-h1',
        metadata: expect.objectContaining({
          articleId: 'article-1',
          materialIds: ['existing-mat'],
          reused: true,
        }),
        summary: '从推荐开始创作',
      }),
    )
  })

  it('startWriting creates a master article and three variants from a persisted opportunity idempotently', async () => {
    prisma.creationOpportunity.findMany.mockResolvedValue([])
    prisma.creationOpportunity.findUnique = jest.fn().mockResolvedValue({
      id: '18531e1f-59fc-42d1-82ff-387ae7643ff0',
      title: 'AI 编程热点怎么影响前端新手',
      angle: '从一个小实验判断是否值得跟进',
      reason: '两个热点都指向 AI 编程工作流变化',
      strategyId: currentStrategy.id,
      strategy: {
        ...currentStrategy,
        platformStyles: [
          { platform: 'xiaohongshu', styleId: 'style-xhs' },
          { platform: 'toutiao', styleId: 'style-tt' },
          { platform: 'baijiahao', styleId: 'style-bjh' },
        ],
      },
      hotspots: [
        { hotspotId: 'h1', hotspot: hotspots[0] },
        { hotspotId: 'h2', hotspot: hotspots[1] },
      ],
    })
    prisma.article.findUnique.mockResolvedValueOnce(null)
    prisma.material.findFirst.mockResolvedValue(null)
    prisma.material.create
      .mockResolvedValueOnce({ id: 'mat-1' })
      .mockResolvedValueOnce({ id: 'mat-2' })
    prisma.article.create.mockResolvedValue({ id: 'article-1' })
    prisma.articleMaterial.upsert.mockResolvedValue({})
    prisma.articleVariant.createMany.mockResolvedValue({ count: 3 })

    const result = await service.startWriting('18531e1f-59fc-42d1-82ff-387ae7643ff0')

    expect(prisma.creationOpportunity.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({ strategy: true }),
      }),
    )
    expect(prisma.article.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        opportunityId: '18531e1f-59fc-42d1-82ff-387ae7643ff0',
        strategyId: currentStrategy.id,
        angle: '从一个小实验判断是否值得跟进',
        sourceMode: 'strategy_hotspot',
      }),
    })
    expect(prisma.articleVariant.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ platform: 'xiaohongshu', styleId: null }),
        expect.objectContaining({ platform: 'toutiao', styleId: null }),
        expect.objectContaining({ platform: 'baijiahao', styleId: null }),
      ]),
    })
    expect(result).toEqual({
      articleId: 'article-1',
      materialIds: ['mat-1', 'mat-2'],
      variantPlatforms: ['xiaohongshu', 'toutiao', 'baijiahao'],
      reused: false,
    })

    prisma.article.findUnique.mockResolvedValueOnce({ id: 'article-1' })
    await expect(
      service.startWriting('18531e1f-59fc-42d1-82ff-387ae7643ff0'),
    ).resolves.toMatchObject({
      articleId: 'article-1',
      reused: true,
    })
  })
})
