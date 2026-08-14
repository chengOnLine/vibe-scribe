import { Test, TestingModule } from '@nestjs/testing'
import { NotFoundException } from '@nestjs/common'
import { HotspotsService } from './hotspots.service'
import { PrismaService } from '../../prisma/prisma.service'
import { AIService } from '../ai/ai.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import {
  MaterialSourceType,
  MaterialType,
  OperationActorType,
  OperationResult,
} from '@vibe-scribe/shared'
import { COLLECTORS } from './collectors'

const hotspotRecord = {
  id: 'hotspot-1',
  type: 'article',
  title: 'AI 写作实测',
  keyword: 'AI写作',
  keywords: ['AI写作'],
  summary: '摘要',
  content: '正文',
  sourceId: 'source-1',
  sourceText: '少数派',
  sourceUrl: 'https://sspai.com',
  heatScore: 80,
  collectedAt: new Date().toISOString(),
  status: 'active',
  createdAt: new Date(),
  updatedAt: new Date(),
}

function createMockPrisma() {
  return {
    hotspot: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    sourceConfig: { findMany: jest.fn() },
    material: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    article: { create: jest.fn(), findUnique: jest.fn() },
    articleMaterial: { upsert: jest.fn() },
    $transaction: jest.fn(),
  }
}

describe('HotspotsService', () => {
  let service: HotspotsService
  let prisma: ReturnType<typeof createMockPrisma>
  const aiMock = { enrichHotspot: jest.fn() }
  const operationLogsMock = { record: jest.fn() }

  beforeEach(async () => {
    aiMock.enrichHotspot.mockReset()
    aiMock.enrichHotspot.mockResolvedValue({ summary: 'AI 摘要', keywords: ['AI'] })
    operationLogsMock.record.mockReset()
    const mock = createMockPrisma()
    mock.$transaction.mockImplementation((fn) => fn(mock))
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HotspotsService,
        { provide: PrismaService, useValue: mock },
        { provide: AIService, useValue: aiMock },
        { provide: OperationLogsService, useValue: operationLogsMock },
      ],
    }).compile()

    service = module.get<HotspotsService>(HotspotsService)
    prisma = module.get(PrismaService)
  })

  it('findPage 返回分页并附带 materialId 标记', async () => {
    prisma.hotspot.findMany.mockResolvedValue([hotspotRecord])
    prisma.hotspot.count.mockResolvedValue(1)
    prisma.material.findMany.mockResolvedValue([{ hotspotId: 'hotspot-1', id: 'mat-1' }])
    const result = await service.findPage({ page: 1, pageSize: 10 })
    expect(result.total).toBe(1)
    expect(result.items[0]).toMatchObject({ materialId: 'mat-1', sourceName: '少数派' })
  })

  it('findPage 来源名优先 sourceText（聚合信源内各平台真实来源）', async () => {
    // TopHub 聚合信源：sourceText 记录真实平台（量子位），source.name 只是 TopHub
    prisma.hotspot.findMany.mockResolvedValue([
      { ...hotspotRecord, sourceText: '量子位', source: { name: 'TopHub' } },
    ])
    prisma.hotspot.count.mockResolvedValue(1)
    prisma.material.findMany.mockResolvedValue([])
    const result = await service.findPage({ page: 1, pageSize: 10 })
    expect(result.items[0].sourceName).toBe('量子位')
  })

  it('findPage 未指定渠道时仅查询启用信源的热点（停用信源热点不展示）', async () => {    prisma.hotspot.findMany.mockResolvedValue([])
    prisma.hotspot.count.mockResolvedValue(0)
    prisma.material.findMany.mockResolvedValue([])
    await service.findPage({ page: 1, pageSize: 10 })
    const where = prisma.hotspot.findMany.mock.calls[0][0].where
    // 启停过滤在 AND 中（顶层 OR 保留给 keyword 搜索）
    expect(where.AND).toEqual([
      { OR: [{ source: { status: 'active' } }, { sourceId: null }] },
    ])
    // 指定 sourceId 时精确匹配，不加启停过滤
    await service.findPage({ page: 1, pageSize: 10, sourceId: 'source-1' })
    const where2 = prisma.hotspot.findMany.mock.calls[1][0].where
    expect(where2.sourceId).toBe('source-1')
    expect(where2.AND).toBeUndefined()
  })

  it('findOne 不存在抛 NotFound', async () => {
    prisma.hotspot.findUnique.mockResolvedValue(null)
    await expect(service.findOne('nope')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('convertToMaterials 已转素材时复用不重复创建', async () => {
    prisma.hotspot.findUnique.mockResolvedValue(hotspotRecord)
    prisma.material.findFirst.mockResolvedValue({ id: 'existing-mat' })
    const result = await service.convertToMaterials({ hotspotIds: ['hotspot-1'] })
    expect(result.materialIds).toEqual(['existing-mat'])
    expect(prisma.material.create).not.toHaveBeenCalled()
  })

  it('convertToMaterials 未转素材时创建文章素材（hotspot_radar）', async () => {
    prisma.hotspot.findUnique.mockResolvedValue(hotspotRecord)
    prisma.material.findFirst.mockResolvedValue(null)
    prisma.material.create.mockResolvedValue({ id: 'new-mat' })
    const result = await service.convertToMaterials({ hotspotIds: ['hotspot-1'] })
    expect(result.materialIds).toEqual(['new-mat'])
    expect(prisma.material.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: MaterialType.Article,
        sourceType: MaterialSourceType.HotspotRadar,
        hotspotId: 'hotspot-1',
        title: 'AI 写作实测',
      }),
    })
    expect(operationLogsMock.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'hotspots',
        action: 'convert_hotspot_to_material',
        targetType: 'hotspot',
        metadata: expect.objectContaining({ materialIds: ['new-mat'], affectedCount: 1 }),
        summary: '热点转素材：1 条',
      }),
    )
  })

  describe('collect 真实采集', () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch')
    const krResponse = {
      code: 0,
      data: {
        hotRankList: [
          {
            itemId: 9001,
            templateMaterial: {
              widgetTitle: '真实热点标题',
              publishTime: Date.now(),
              authorName: '36氪',
              statRead: 40000,
            },
          },
          {
            itemId: 9002,
            templateMaterial: {
              widgetTitle: '另一条热点',
              publishTime: Date.now(),
              authorName: '36氪',
              statRead: 8000,
            },
          },
        ],
      },
    }

    beforeEach(() => {
      fetchSpy.mockReset()
      fetchSpy.mockResolvedValue({ ok: true, json: async () => krResponse } as never)
    })

    it('无启用信源时返回提示', async () => {
      prisma.sourceConfig.findMany.mockResolvedValue([])
      const result = await service.collect({})
      expect(result.collectedCount).toBe(0)
      expect(result.message).toContain('没有启用的信源')
      expect(operationLogsMock.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'hotspots',
          action: 'collect_hotspots',
          targetType: 'hotspot',
          metadata: expect.objectContaining({ collectedCount: 0, skippedCount: 0 }),
          summary: '采集热点：新增 0 条，跳过 0 条重复',
        }),
      )
    })

    it('collect 记录 actorType：默认 user，显式传入时透传给日志', async () => {
      prisma.sourceConfig.findMany.mockResolvedValue([])
      // 默认（用户手动采集）记录 user
      await service.collect({})
      expect(operationLogsMock.record).toHaveBeenLastCalledWith(
        expect.objectContaining({ actorType: OperationActorType.User }),
      )
      // 定时任务传入 scheduled_task → 日志按实际触发者记录
      await service.collect({}, { actorType: OperationActorType.ScheduledTask })
      expect(operationLogsMock.record).toHaveBeenLastCalledWith(
        expect.objectContaining({ actorType: OperationActorType.ScheduledTask }),
      )
      // 主路径同样透传
      prisma.sourceConfig.findMany.mockResolvedValue([
        { id: 'source-36kr', name: '36氪', url: 'https://36kr.com', type: 'media_site', status: 'active' },
      ])
      prisma.hotspot.findFirst.mockResolvedValue(null)
      prisma.hotspot.create.mockResolvedValue({ id: 'new-hotspot' })
      await service.collect({}, { actorType: OperationActorType.System })
      expect(operationLogsMock.record).toHaveBeenLastCalledWith(
        expect.objectContaining({ actorType: OperationActorType.System }),
      )
    })

    it('单个信源失败时返回 partial_success、失败摘要与采集耗时', async () => {
      prisma.sourceConfig.findMany.mockResolvedValue([
        { id: 'bad-source', name: '失败信源', url: 'https://36kr.com', status: 'active' },
        { id: 'ok-source', name: '正常信源', url: 'https://sspai.com', status: 'active' },
      ])
      const kr = COLLECTORS.find((collector) => collector.name === '36kr')!
      const sspai = COLLECTORS.find((collector) => collector.name === 'sspai')!
      const krSpy = jest.spyOn(kr, 'collect').mockRejectedValue(new Error('network down'))
      const sspaiSpy = jest.spyOn(sspai, 'collect').mockResolvedValue([])

      try {
        const result = await service.collect({}, { skipEnrich: true })

        expect(result).toMatchObject({
          collectedCount: 0,
          outcome: OperationResult.PartialSuccess,
          failedSources: [
            { id: 'bad-source', name: '失败信源', error: 'network down' },
          ],
        })
        expect(operationLogsMock.record).toHaveBeenCalledWith(
          expect.objectContaining({
            result: OperationResult.PartialSuccess,
            durationMs: expect.any(Number),
            metadata: expect.objectContaining({ failedSourceCount: 1 }),
          }),
        )
      } finally {
        krSpy.mockRestore()
        sspaiSpy.mockRestore()
      }
    })

    it('所有受支持信源均失败时记录失败日志并抛错', async () => {
      prisma.sourceConfig.findMany.mockResolvedValue([
        { id: 'bad-source', name: '失败信源', url: 'https://36kr.com', status: 'active' },
      ])
      const kr = COLLECTORS.find((collector) => collector.name === '36kr')!
      const krSpy = jest.spyOn(kr, 'collect').mockRejectedValue(new Error('network down'))

      try {
        await expect(service.collect({}, { skipEnrich: true })).rejects.toThrow(
          '所有信源采集失败',
        )
        expect(operationLogsMock.record).toHaveBeenCalledWith(
          expect.objectContaining({
            result: OperationResult.Failed,
            durationMs: expect.any(Number),
            errorCode: 'HOTSPOT_COLLECT_FAILED',
          }),
        )
      } finally {
        krSpy.mockRestore()
      }
    })

    it('采集 36kr 信源并按 sourceUrl 去重入库，新条目触发 AI 富化', async () => {
      prisma.sourceConfig.findMany.mockResolvedValue([
        { id: 'source-36kr', name: '36氪', url: 'https://36kr.com', type: 'media_site', status: 'active' },
      ])
      // 第一条已存在（去重），第二条新建
      prisma.hotspot.findFirst
        .mockResolvedValueOnce({ id: 'existing' })
        .mockResolvedValueOnce(null)
      prisma.hotspot.create.mockResolvedValue({ id: 'new-hotspot' })

      const result = await service.collect({})
      expect(result.collectedCount).toBe(1)
      expect(result.skippedCount).toBe(1)
      expect(prisma.hotspot.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          title: '另一条热点',
          sourceUrl: 'https://36kr.com/p/9002',
          sourceId: 'source-36kr',
          summary: null,
          content: null,
          coverImage: null,
        }),
      })
      // 新入库条目交给 AI 富化补摘要/关键词
      expect(aiMock.enrichHotspot).toHaveBeenCalledWith('new-hotspot')
      expect(operationLogsMock.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'hotspots',
          action: 'collect_hotspots',
          metadata: expect.objectContaining({ collectedCount: 1, skippedCount: 1 }),
          summary: '采集热点：新增 1 条，跳过 1 条重复',
        }),
      )
    })

    it('已存在热点正文为空时补全为结构化 HTML（掘金旧热点升级），不计新增', async () => {
      prisma.sourceConfig.findMany.mockResolvedValue([
        { id: 'source-juejin', name: '掘金', url: 'https://juejin.cn', type: 'media_site', status: 'active' },
      ])
      // 旧热点：sourceUrl 已存在但 content 为空（之前采集未抓正文），heatScore 与本次一致（不触发热度刷新）
      prisma.hotspot.findFirst.mockResolvedValue({ id: 'old-hotspot', content: null, heatScore: 45 })
      prisma.hotspot.update.mockResolvedValue({ id: 'old-hotspot' })
      fetchSpy.mockImplementation(async (url: string) => {
        if (String(url).includes('/post/')) {
          return {
            ok: true,
            text: async () => '<div class="article-viewer"><p>完整正文内容</p></div>',
          } as never
        }
        // 推荐流列表：一条已存在的热点
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                item_info: {
                  article_info: {
                    article_id: '1',
                    title: '旧热点标题',
                    brief_content: '摘要',
                    ctime: 1780000000,
                    view_count: 1000,
                  },
                  author_user_info: { user_name: '作者A' },
                },
              },
            ],
          }),
        } as never
      })

      const result = await service.collect({})
      // 未新增、未重复入库，只是补全正文为 HTML
      expect(result.collectedCount).toBe(0)
      expect(prisma.hotspot.create).not.toHaveBeenCalled()
      expect(prisma.hotspot.update).toHaveBeenCalledWith({
        where: { id: 'old-hotspot' },
        data: { content: '<p>完整正文内容</p>' },
      })
    })

    it('已存在热点已有 HTML 正文时不覆盖（保留原正文）', async () => {
      prisma.sourceConfig.findMany.mockResolvedValue([
        { id: 'source-juejin', name: '掘金', url: 'https://juejin.cn', type: 'media_site', status: 'active' },
      ])
      prisma.hotspot.findFirst.mockResolvedValue({ id: 'existing', content: '<p>已有正文</p>', heatScore: 45 })
      fetchSpy.mockImplementation(async (url: string) => {
        if (String(url).includes('/post/')) {
          return {
            ok: true,
            text: async () => '<div class="article-viewer"><p>新正文</p></div>',
          } as never
        }
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                item_info: {
                  article_info: {
                    article_id: '1',
                    title: '标题',
                    brief_content: '摘要',
                    ctime: 1780000000,
                    view_count: 1000,
                  },
                  author_user_info: { user_name: '作者A' },
                },
              },
            ],
          }),
        } as never
      })

      const result = await service.collect({})
      expect(result.collectedCount).toBe(0)
      expect(prisma.hotspot.update).not.toHaveBeenCalled()
    })

    it('已存在热点缺封面时补封面，不覆盖已有 HTML 正文', async () => {
      prisma.sourceConfig.findMany.mockResolvedValue([
        { id: 'source-juejin', name: '掘金', url: 'https://juejin.cn', type: 'media_site', status: 'active' },
      ])
      prisma.hotspot.findFirst.mockResolvedValue({ id: 'exist', content: '<p>已有正文</p>', heatScore: 45 })
      prisma.hotspot.update.mockResolvedValue({ id: 'exist' })
      fetchSpy.mockImplementation(async (url: string) => {
        if (String(url).includes('/post/')) {
          return {
            ok: true,
            text: async () => '<div class="article-viewer"><p>新正文</p></div>',
          } as never
        }
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                item_info: {
                  article_info: {
                    article_id: '1',
                    title: '标题',
                    brief_content: '摘要',
                    ctime: 1780000000,
                    view_count: 1000,
                    cover_image: 'https://p3-xtjj-sign.byteimg.com/c.png',
                  },
                  author_user_info: { user_name: '作者A' },
                },
              },
            ],
          }),
        } as never
      })

      const result = await service.collect({})
      expect(result.collectedCount).toBe(0)
      // 正文已是 HTML 不覆盖，仅补封面
      expect(prisma.hotspot.update).toHaveBeenCalledWith({
        where: { id: 'exist' },
        data: { coverImage: 'https://p3-xtjj-sign.byteimg.com/c.png' },
      })
    })

    it('热度刷新：已存在热点热度变化时升级 heatScore，skipEnrich 跳过 AI 富化', async () => {
      prisma.sourceConfig.findMany.mockResolvedValue([
        { id: 'source-juejin', name: '掘金', url: 'https://juejin.cn', type: 'media_site', status: 'active' },
      ])
      // 已存在热点：正文已是 HTML（不覆盖）、旧热度 60；本次采集 view_count 80000 → heatScore 90
      prisma.hotspot.findFirst.mockResolvedValue({ id: 'hot', content: '<p>正文</p>', heatScore: 60 })
      prisma.hotspot.update.mockResolvedValue({ id: 'hot' })
      fetchSpy.mockImplementation(async (url: string) => {
        if (String(url).includes('/post/')) {
          return {
            ok: true,
            text: async () => '<div class="article-viewer"><p>正文</p></div>',
          } as never
        }
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                item_info: {
                  article_info: {
                    article_id: '1',
                    title: '标题',
                    brief_content: '摘要',
                    ctime: 1780000000,
                    view_count: 80000,
                  },
                  author_user_info: { user_name: '作者A' },
                },
              },
            ],
          }),
        } as never
      })

      const result = await service.collect({}, { skipEnrich: true })
      expect(result.collectedCount).toBe(0)
      // 仅热度变化 → 只更新 heatScore，不覆盖已有 HTML 正文
      expect(prisma.hotspot.update).toHaveBeenCalledWith({
        where: { id: 'hot' },
        data: { heatScore: 90 },
      })
      // skipEnrich 模式不触发 AI 富化（定时刷新零 AI 开销）
      expect(aiMock.enrichHotspot).not.toHaveBeenCalled()
    })

    it('采集少数派信源落库真实摘要/正文/关键词并触发 AI 富化', async () => {
      prisma.sourceConfig.findMany.mockResolvedValue([
        { id: 'source-sspai', name: '少数派', url: 'https://sspai.com', type: 'media_site', status: 'active' },
      ])
      prisma.hotspot.findFirst.mockResolvedValue(null)
      prisma.hotspot.create.mockResolvedValue({ id: 'sspai-hotspot' })
      fetchSpy.mockImplementation(async (url: string) => {
        if (String(url).includes('/api/v1/articles')) {
          return {
            ok: true,
            json: async () => ({
              list: [
                {
                  id: 113157,
                  title: '写给不会编程的人',
                  summary: '真实摘要',
                  released_at: 1786066337,
                  author: { nickname: '作者A' },
                  custom_tags: ['AI'],
                  views_count: 0,
                },
              ],
            }),
          } as never
        }
        return {
          ok: true,
          text: async () => '<div class="article-body"><p>正文内容</p></div>',
        } as never
      })

      const result = await service.collect({})
      expect(result.collectedCount).toBe(1)
      expect(prisma.hotspot.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          title: '写给不会编程的人',
          summary: '真实摘要',
          content: '正文内容',
          coverImage: null,
          keywords: ['AI', '作者A'],
        }),
      })
      expect(aiMock.enrichHotspot).toHaveBeenCalledWith('sspai-hotspot')
    })

    it('enrichHotspot 补全后返回最新视图', async () => {
      aiMock.enrichHotspot.mockResolvedValue({ summary: 'AI 摘要', keywords: ['AI'] })
      prisma.hotspot.findUnique.mockResolvedValue(hotspotRecord)
      prisma.material.findFirst.mockResolvedValue(null)
      const view = await service.enrichHotspot('hotspot-1')
      expect(aiMock.enrichHotspot).toHaveBeenCalledWith('hotspot-1')
      expect(view).toMatchObject({ id: 'hotspot-1', title: 'AI 写作实测' })
      expect(operationLogsMock.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'hotspots',
          action: 'enrich_hotspot',
          targetType: 'hotspot',
          targetId: 'hotspot-1',
          targetTitle: 'AI 写作实测',
          summary: '补全热点：AI 写作实测',
        }),
      )
    })
  })

  it('citeToWorkbench 无 articleId 时新建文章并建立引用', async () => {
    prisma.hotspot.findUnique.mockResolvedValue(hotspotRecord)
    prisma.material.findFirst.mockResolvedValue(null)
    prisma.material.create.mockResolvedValue({ id: 'new-mat' })
    prisma.article.create.mockResolvedValue({ id: 'new-article' })
    prisma.articleMaterial.upsert.mockResolvedValue({})
    const result = await service.citeToWorkbench({ hotspotIds: ['hotspot-1'] })
    expect(result).toEqual({ articleId: 'new-article', materialIds: ['new-mat'] })
    expect(prisma.article.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: 'idea', sourceMode: 'radar_selected' }),
    })
    expect(operationLogsMock.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'hotspots',
        action: 'cite_material',
        targetType: 'material',
        metadata: expect.objectContaining({ articleId: 'new-article', materialIds: ['new-mat'] }),
        summary: '热点引用到工作台：1 条',
      }),
    )
  })

  describe('cleanupContentless 无正文清理', () => {
    it('删除未引用的无正文热点，保留被素材引用的记录', async () => {
      prisma.hotspot.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }])
      prisma.material.findMany.mockResolvedValue([{ hotspotId: 'b' }])
      prisma.hotspot.deleteMany.mockResolvedValue({ count: 1 })

      const result = await service.cleanupContentless()
      expect(result).toEqual({ deletedCount: 1, skippedReferenced: 1 })
      expect(prisma.hotspot.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['a'] } },
      })
      // 无正文查询口径：content 为空 / 纯文本（无 HTML 标签）均命中
      const where = prisma.hotspot.findMany.mock.calls[0][0].where
      expect(where.OR).toEqual([
        { content: null },
        { content: '' },
        { content: { not: { contains: '<' } } },
      ])
      expect(operationLogsMock.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'hotspots',
          action: 'cleanup_hotspots',
          targetType: 'hotspot',
          metadata: expect.objectContaining({ deletedCount: 1, skippedReferenced: 1 }),
          summary: '清理无正文热点：删除 1 条，保留被引用 1 条',
        }),
      )
    })

    it('无无正文记录时直接返回 0', async () => {
      prisma.hotspot.findMany.mockResolvedValue([])
      const result = await service.cleanupContentless()
      expect(result).toEqual({ deletedCount: 0, skippedReferenced: 0 })
      expect(prisma.hotspot.deleteMany).not.toHaveBeenCalled()
      expect(operationLogsMock.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'hotspots',
          action: 'cleanup_hotspots',
          metadata: expect.objectContaining({ deletedCount: 0, skippedReferenced: 0 }),
          summary: '清理无正文热点：删除 0 条，保留被引用 0 条',
        }),
      )
    })
  })
})
