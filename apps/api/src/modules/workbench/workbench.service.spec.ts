import { Test, TestingModule } from '@nestjs/testing'
import { BadRequestException, NotFoundException } from '@nestjs/common'
import { WorkbenchService } from './workbench.service'
import { PrismaService } from '../../prisma/prisma.service'
import { AIService } from '../ai/ai.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import { AiServiceException } from '../../common/errors/ai-service.exception'
import { ArticleStatus, ArticleVersionSource, GenerationStatus } from '@vibe-scribe/shared'
import { buildRewriteBlocks, hashMarkdown } from './markdown-rewrite'

const aiMock = {
  rewriteArticle: jest.fn(),
  generateArticle: jest.fn().mockResolvedValue({
    title: 'AI 生成标题',
    body: 'AI 生成的正文',
    summary: '摘要',
    keywords: ['AI'],
    modelConfigId: null,
  }),
}

const articleRecord = {
  id: 'a1',
  title: null,
  topic: null,
  angle: null,
  summary: null,
  body: null,
  status: 'idea',
  tags: [],
  coverImageIds: [],
  strategyId: null,
  styleId: null,
  sourceMode: 'manual',
  archivedFromStatus: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  coverImages: [],
  materials: [],
}

const article = (overrides: Record<string, unknown> = {}) => ({
  ...articleRecord,
  ...overrides,
})

const messageRecord = (overrides: Record<string, unknown> = {}) => ({
  id: 'message-1',
  role: 'assistant',
  content: '已生成修改',
  status: 'success',
  proposalId: 'proposal-1',
  errorMessage: null,
  createdAt: new Date(),
  ...overrides,
})

const proposalRecord = (overrides: Record<string, unknown> = {}) => ({
  id: 'proposal-1',
  articleId: 'article-1',
  baseBodyHash: hashMarkdown('# 原文'),
  baseUpdatedAt: new Date(),
  baseMarkdown: '# 原文',
  proposedMarkdown: '# 新标题\n\n原文',
  diffBlocks: buildRewriteBlocks('# 原文', '# 新标题\n\n原文'),
  styleId: null,
  modelConfigId: 'model-1',
  generationTraceId: 'trace-1',
  status: 'pending',
  appliedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
})

function createMockPrisma() {
  const mock = {
    article: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    mediaFile: { findMany: jest.fn() },
    articleMaterial: {
      upsert: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    material: { findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn() },
    hotspot: { findUnique: jest.fn() },
    modelConfig: { findUnique: jest.fn() },
    creationOpportunity: { findUnique: jest.fn() },
    contentStrategy: { findUnique: jest.fn() },
    styleProfile: { findUnique: jest.fn() },
    articleAiConversation: { findUnique: jest.fn(), upsert: jest.fn() },
    articleAiMessage: { create: jest.fn() },
    articleRewriteProposal: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    generationTrace: { create: jest.fn() },
    articleVersion: { create: jest.fn() },
    $transaction: jest.fn(),
  }
  mock.$transaction.mockImplementation((items) =>
    Array.isArray(items) ? Promise.all(items) : items(mock),
  )
  return mock
}

describe('WorkbenchService', () => {
  let service: WorkbenchService
  let prisma: ReturnType<typeof createMockPrisma>
  let operationLogs: { record: jest.Mock }

  beforeEach(async () => {
    jest.clearAllMocks()
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkbenchService,
        { provide: PrismaService, useValue: createMockPrisma() },
        { provide: AIService, useValue: aiMock },
        { provide: OperationLogsService, useValue: { record: jest.fn() } },
      ],
    }).compile()

    service = module.get<WorkbenchService>(WorkbenchService)
    prisma = module.get(PrismaService)
    operationLogs = module.get(OperationLogsService)
  })

  it('getArticle 不存在抛 NotFound', async () => {
    prisma.article.findUnique.mockResolvedValue(null)
    await expect(service.getArticle('nope')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('读取文章时移除正文开头的重复一级标题', async () => {
    prisma.article.findUnique.mockResolvedValue(
      article({
        title: '顶部标题',
        body: '# 正文重复标题\n\n第一段正文\n\n## 小节',
      }),
    )

    const result = await service.getArticle('a1')

    expect(result.article.body).toBe('第一段正文\n\n## 小节')
  })

  it('save 灵感输入正文自动转草稿', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      body: '正文内容',
      status: ArticleStatus.Draft,
    })
    const result = await service.save('a1', { body: '正文内容' })
    expect(result.article.status).toBe(ArticleStatus.Draft)
    expect(prisma.article.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: ArticleStatus.Draft }),
      }),
    )
  })

  it('save 无正文的灵感保持灵感', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    prisma.article.update.mockResolvedValue({ ...articleRecord, title: '只有标题' })
    const result = await service.save('a1', { title: '只有标题' })
    expect(result.article.status).toBe(ArticleStatus.Idea)
  })

  it('complete 无正文抛 BadRequest', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    await expect(service.complete('a1', { title: 't' })).rejects.toBeInstanceOf(
      BadRequestException,
    )
  })

  it('complete 有标题正文 → completed', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      title: '标题',
      body: '正文',
      status: ArticleStatus.Completed,
    })
    const result = await service.complete('a1', { title: '标题', body: '正文' })
    expect(result.article.status).toBe(ArticleStatus.Completed)
  })

  it('saves an active article style', async () => {
    prisma.article.findUnique.mockResolvedValue(article())
    prisma.styleProfile.findUnique.mockResolvedValue({ id: 'style-1', status: 'active' })
    prisma.article.update.mockResolvedValue(article({ styleId: 'style-1' }))
    await service.save('article-1', { styleId: 'style-1' })
    expect(prisma.article.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ styleId: 'style-1' }) }),
    )
  })

  it('rejects disabled styles', async () => {
    prisma.article.findUnique.mockResolvedValue(article())
    prisma.styleProfile.findUnique.mockResolvedValue({ id: 'style-1', status: 'disabled' })
    await expect(service.save('article-1', { styleId: 'style-1' })).rejects.toThrow(
      '所选风格不可用',
    )
  })

  it('creates and generates a draft from a recommendation using the selected style and model', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue({
      id: 'style-1',
      status: 'active',
      prompt: '结论先行，像同事交流',
    })
    prisma.modelConfig.findUnique.mockResolvedValue({
      id: 'model-1',
      status: 'active',
      purposes: ['generate_draft'],
    })
    prisma.creationOpportunity.findUnique.mockResolvedValue({
      id: 'opp-1',
      title: '推荐标题',
      angle: '实操角度',
      reason: '推荐理由',
      strategyId: 'strategy-1',
      strategy: { id: 'strategy-1', name: '开发者策略', audience: '初级开发者', angles: '实操' },
      hotspots: [
        {
          hotspotId: 'hotspot-1',
          hotspot: {
            id: 'hotspot-1',
            title: '热点标题',
            keyword: '热点',
            keywords: ['热点'],
            content: '热点正文',
            summary: '热点摘要',
            sourceId: 'source-1',
            sourceText: '信源',
            sourceUrl: 'https://example.com/hotspot',
            collectedAt: '2026-08-17',
          },
        },
      ],
    })
    prisma.material.findFirst.mockResolvedValue(null)
    prisma.material.create.mockResolvedValue({ id: 'material-1' })
    prisma.article.create.mockResolvedValue(article({ id: 'article-1' }))
    prisma.articleMaterial.create.mockResolvedValue({})
    prisma.article.findUnique
      .mockResolvedValueOnce(article({ id: 'article-1', title: '顶部标题', styleId: 'style-1' }))
      .mockResolvedValueOnce(article({ id: 'article-1', styleId: 'style-1' }))
    prisma.contentStrategy.findUnique.mockResolvedValue({
      id: 'strategy-1',
      name: '开发者策略',
      audience: '初级开发者',
      angles: '实操',
    })
    prisma.generationTrace.create.mockResolvedValue({ id: 'trace-1' })
    prisma.articleVersion.create.mockResolvedValue({ id: 'version-1' })
    prisma.article.update.mockResolvedValue(
      article({ id: 'article-1', styleId: 'style-1', body: '# 生成正文', status: 'draft' }),
    )

    const result = await service.createAiDraft({
      recommendationId: 'opp-1',
      styleId: 'style-1',
      modelId: 'model-1',
    })

    expect(aiMock.generateArticle).toHaveBeenCalledWith(
      expect.objectContaining({
        stylePrompt: '结论先行，像同事交流',
        modelId: 'model-1',
      }),
    )
    // AI 调用可能长达 180s，事务必须显式放宽超时，否则默认 5s 超时导致事务中止
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ timeout: expect.any(Number) }),
    )
    expect(prisma.article.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: '顶部标题',
          body: 'AI 生成的正文',
          styleId: 'style-1',
          status: ArticleStatus.Draft,
        }),
      }),
    )
    expect(result).toEqual(
      expect.objectContaining({ articleId: 'article-1' }),
    )
  })

  it('AI 生成失败时 createAiDraft 抛错，不返回文章结果', async () => {
    prisma.styleProfile.findUnique.mockResolvedValue({
      id: 'style-1',
      status: 'active',
      prompt: '结论先行，像同事交流',
    })
    prisma.modelConfig.findUnique.mockResolvedValue({
      id: 'model-1',
      status: 'active',
      purposes: ['generate_draft'],
    })
    prisma.creationOpportunity.findUnique.mockResolvedValue({
      id: 'opp-1',
      title: '推荐标题',
      angle: '实操角度',
      reason: '推荐理由',
      strategyId: 'strategy-1',
      strategy: { id: 'strategy-1', name: '开发者策略', audience: '初级开发者', angles: '实操' },
      hotspots: [],
    })
    prisma.material.findFirst.mockResolvedValue(null)
    prisma.material.create.mockResolvedValue({ id: 'material-1' })
    prisma.article.create.mockResolvedValue(article({ id: 'article-1' }))
    prisma.article.findUnique.mockResolvedValue(
      article({ id: 'article-1', styleId: 'style-1' }),
    )
    prisma.articleMaterial.create.mockResolvedValue({})
    aiMock.generateArticle.mockRejectedValueOnce(
      new AiServiceException('生成初稿失败：模型调用失败: 529'),
    )

    await expect(
      service.createAiDraft({
        recommendationId: 'opp-1',
        styleId: 'style-1',
        modelId: 'model-1',
      }),
    ).rejects.toThrow('生成初稿失败：模型调用失败: 529')
    // 事务包裹：AI 失败时整条写路径（素材/文章/引用/生成）回滚，不残留文章
    expect(prisma.$transaction).toHaveBeenCalled()
  })

  it('restores messages and the latest pending proposal', async () => {
    prisma.article.findUnique.mockResolvedValue(article())
    prisma.articleAiConversation.findUnique.mockResolvedValue({
      messages: [messageRecord()],
    })
    prisma.articleRewriteProposal.findFirst.mockResolvedValue(proposalRecord())
    await expect(service.getAssistantState('article-1')).resolves.toMatchObject({
      messages: [expect.objectContaining({ role: 'assistant' })],
      pendingProposal: expect.objectContaining({ status: 'pending' }),
    })
  })

  it('gets a scoped rewrite proposal and normalizes diff blocks', async () => {
    prisma.articleRewriteProposal.findFirst.mockResolvedValue(
      proposalRecord({ diffBlocks: null }),
    )
    await expect(
      service.getRewriteProposal('article-1', 'proposal-1'),
    ).resolves.toMatchObject({
      id: 'proposal-1',
      diffBlocks: [],
    })
    expect(prisma.articleRewriteProposal.findFirst).toHaveBeenCalledWith({
      where: { id: 'proposal-1', articleId: 'article-1' },
    })
  })

  it('creates a proposal without changing Article.body', async () => {
    prisma.article.findUnique.mockResolvedValue(article({
      body: '# 原文',
      styleId: 'style-1',
      materials: [
        {
          materialId: 'material-1',
          material: {
            title: '素材 A',
            aiSummary: '摘要',
            description: null,
            body: '正文摘录',
            originalUrl: null,
          },
        },
      ],
    }))
    prisma.articleAiConversation.upsert.mockResolvedValue({ id: 'conversation-1' })
    prisma.styleProfile.findUnique.mockResolvedValue({
      id: 'style-1',
      name: '简洁',
      prompt: '短句',
      status: 'active',
    })
    aiMock.rewriteArticle.mockResolvedValue({ markdown: '# 新标题\n\n原文', modelConfigId: 'model-1' })
    prisma.generationTrace.create.mockResolvedValue({ id: 'trace-1' })
    prisma.articleRewriteProposal.create.mockResolvedValue(proposalRecord())

    await service.createRewriteProposal('article-1', {
      instruction: '修改标题',
      baseBodyHash: hashMarkdown('# 原文'),
    })

    expect(aiMock.rewriteArticle).toHaveBeenCalledWith(expect.objectContaining({
      markdown: '# 原文',
      materials: expect.any(Array),
      style: expect.objectContaining({ id: 'style-1' }),
    }))
    expect(prisma.article.update).not.toHaveBeenCalled()
    expect(prisma.articleVersion.create).not.toHaveBeenCalled()
  })

  it('records a failed assistant message and trace without a proposal', async () => {
    prisma.article.findUnique.mockResolvedValue(article({ body: '# 原文', styleId: null }))
    prisma.articleAiConversation.upsert.mockResolvedValue({ id: 'conversation-1' })
    prisma.articleAiMessage.create.mockResolvedValue(messageRecord())
    prisma.generationTrace.create.mockResolvedValue({ id: 'failed-trace' })
    aiMock.rewriteArticle.mockRejectedValue(new BadRequestException('AI 改写失败：offline'))

    await expect(service.createRewriteProposal('article-1', {
      instruction: '修改标题',
      baseBodyHash: hashMarkdown('# 原文'),
    })).rejects.toThrow('AI 改写失败')

    expect(prisma.articleAiMessage.create).toHaveBeenNthCalledWith(1, expect.objectContaining({
      data: expect.objectContaining({ role: 'user', content: '修改标题' }),
    }))
    expect(prisma.articleAiMessage.create).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ role: 'assistant', status: 'failed' }),
    }))
    expect(prisma.generationTrace.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: GenerationStatus.Failed }),
    }))
    expect(prisma.articleRewriteProposal.create).not.toHaveBeenCalled()
  })

  it('rejects stale client hashes before calling AI', async () => {
    prisma.article.findUnique.mockResolvedValue(article({ body: '# 当前正文' }))
    await expect(service.createRewriteProposal('article-1', {
      instruction: '修改',
      baseBodyHash: hashMarkdown('# 旧正文'),
    })).rejects.toThrow('文章内容已变化')
    expect(aiMock.rewriteArticle).not.toHaveBeenCalled()
  })

  it('requires the current pending proposal to be handled first', async () => {
    prisma.article.findUnique.mockResolvedValue(article({ body: '# 原文' }))
    prisma.articleRewriteProposal.findFirst.mockResolvedValue(proposalRecord())
    await expect(service.createRewriteProposal('article-1', {
      instruction: '再次修改',
      baseBodyHash: hashMarkdown('# 原文'),
    })).rejects.toThrow('请先处理当前改稿提案')
    expect(aiMock.rewriteArticle).not.toHaveBeenCalled()
  })

  it('applies accepted blocks once and creates one ai_rewrite version', async () => {
    const proposal = proposalRecord({
      baseMarkdown: '# 标题\n\n旧段落',
      baseBodyHash: hashMarkdown('# 标题\n\n旧段落'),
      diffBlocks: buildRewriteBlocks('# 标题\n\n旧段落', '# 新标题\n\n新段落'),
    })
    prisma.$transaction.mockImplementation(async (fn) => fn(prisma))
    prisma.articleRewriteProposal.findUnique.mockResolvedValue(proposal)
    prisma.article.findUnique.mockResolvedValue(article({
      body: proposal.baseMarkdown,
      updatedAt: proposal.baseUpdatedAt,
    }))
    prisma.article.update.mockResolvedValue(article({ body: '# 新标题\n\n旧段落' }))
    prisma.articleVersion.create.mockResolvedValue({ id: 'version-1' })
    const accepted = [proposal.diffBlocks[0].id]

    const result = await service.applyRewriteProposal('article-1', proposal.id, {
      acceptedBlockIds: accepted,
      baseBodyHash: proposal.baseBodyHash,
    })

    expect(prisma.articleVersion.create).toHaveBeenCalledTimes(1)
    expect(prisma.articleVersion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ source: ArticleVersionSource.AiRewrite }),
    }))
    expect(result.versionId).toBe('version-1')
  })

  it('returns conflict when the current body hash differs', async () => {
    const proposal = proposalRecord({
      baseMarkdown: '# 旧',
      baseBodyHash: hashMarkdown('# 旧'),
      diffBlocks: buildRewriteBlocks('# 旧', '# 候选'),
    })
    prisma.$transaction.mockImplementation(async (fn) => fn(prisma))
    prisma.articleRewriteProposal.findUnique.mockResolvedValue(proposal)
    prisma.article.findUnique.mockResolvedValue(article({ body: '# 新' }))

    await expect(service.applyRewriteProposal('article-1', proposal.id, {
      acceptedBlockIds: proposal.diffBlocks.map((block) => block.id),
      baseBodyHash: proposal.baseBodyHash,
    })).rejects.toThrow('文章内容已变化')

    expect(prisma.article.update).not.toHaveBeenCalled()
    expect(prisma.articleVersion.create).not.toHaveBeenCalled()
    expect(prisma.articleRewriteProposal.update).not.toHaveBeenCalled()
  })

  it('rejecting a proposal never updates the article', async () => {
    prisma.articleRewriteProposal.updateMany.mockResolvedValue({ count: 1 })
    await expect(
      service.rejectRewriteProposal('article-1', 'proposal-1'),
    ).resolves.toEqual({ rejected: true })
    expect(prisma.articleRewriteProposal.updateMany).toHaveBeenCalledWith({
      where: { id: 'proposal-1', articleId: 'article-1', status: 'pending' },
      data: { status: 'rejected' },
    })
    expect(prisma.article.update).not.toHaveBeenCalled()
  })

  it('setCoverImages 超过 6 张抛 BadRequest', async () => {
    const ids = Array.from({ length: 7 }, (_, i) => `f${i}`)
    await expect(service.setCoverImages('a1', { mediaFileIds: ids })).rejects.toBeInstanceOf(
      BadRequestException,
    )
  })

  it('setCoverImages 含视频抛 BadRequest', async () => {
    prisma.mediaFile.findMany.mockResolvedValue([
      { id: 'f1', kind: 'video' },
      { id: 'f2', kind: 'image' },
    ])
    await expect(
      service.setCoverImages('a1', { mediaFileIds: ['f1', 'f2'] }),
    ).rejects.toBeInstanceOf(BadRequestException)
  })

  it('setCoverImages 合法图片更新封面', async () => {
    prisma.mediaFile.findMany.mockResolvedValue([
      { id: 'f1', kind: 'image' },
    ])
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      coverImageIds: ['f1'],
    })
    const result = await service.setCoverImages('a1', { mediaFileIds: ['f1'] })
    expect(result.article.coverImageIds).toEqual(['f1'])
  })

  it('setCoverImages 拖拽排序后 coverImages 按 coverImageIds 顺序返回（不被 findMany 顺序打乱）', async () => {
    // 模拟 Prisma findMany 不按 in 参数顺序返回（按 id 字典序），服务端需按 coverImageIds 重排
    prisma.mediaFile.findMany.mockResolvedValue([
      { id: 'c1', kind: 'image' },
      { id: 'c3', kind: 'image' },
      { id: 'c2', kind: 'image' },
    ])
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      coverImageIds: ['c1', 'c2', 'c3'],
    })
    const result = await service.setCoverImages('a1', {
      mediaFileIds: ['c1', 'c2', 'c3'],
    })
    expect(result.coverImages.map((f: { id: string }) => f.id)).toEqual([
      'c1',
      'c2',
      'c3',
    ])
  })

  it('generateDraft 生成初稿并创建 GenerationTrace 与版本，灵感转草稿', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    prisma.generationTrace.create.mockResolvedValue({ id: 'trace-1' })
    prisma.articleVersion.create.mockResolvedValue({})
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      status: ArticleStatus.Draft,
    })
    const result = await service.generateDraft('a1', {})
    expect(result.generationTraceId).toBe('trace-1')
    expect(result.body).toContain('AI 生成的正文')
    expect(prisma.articleVersion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ source: 'ai_generate', generationTraceId: 'trace-1' }),
    })
  })

  it('createArticle 成功时记录操作日志', async () => {
    prisma.article.create.mockResolvedValue(articleRecord)
    await service.createArticle({ title: '新文章' })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'workbench',
        action: 'create',
        targetType: 'article',
        targetId: 'a1',
      }),
    )
  })

  it('save 成功时记录保存草稿日志', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      body: '正文内容',
      status: ArticleStatus.Draft,
    })
    await service.save('a1', { body: '正文内容' })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'workbench',
        action: 'save_draft',
        targetType: 'article',
        targetId: 'a1',
      }),
    )
  })

  it('complete 成功时记录完成日志', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      title: '标题',
      body: '正文',
      status: ArticleStatus.Completed,
    })
    await service.complete('a1', { title: '标题', body: '正文' })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'workbench',
        action: 'complete_article',
        targetType: 'article',
        targetId: 'a1',
      }),
    )
  })

  it('generateDraft 成功时记录 AI 生成日志并带 versionId', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    prisma.generationTrace.create.mockResolvedValue({ id: 'trace-1' })
    prisma.articleVersion.create.mockResolvedValue({ id: 'version-1' })
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      status: ArticleStatus.Draft,
    })
    await service.generateDraft('a1', {})
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'workbench',
        action: 'generate_draft',
        targetType: 'article',
        targetId: 'a1',
        metadata: { versionId: 'version-1' },
      }),
    )
  })

  it('addMaterials 成功时记录引用素材日志（target 为素材）', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    prisma.articleMaterial.upsert.mockResolvedValue({})
    await service.addMaterials('a1', { materialIds: ['m1', 'm2'] })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'workbench',
        action: 'cite_material',
        targetType: 'material',
        targetId: 'm1',
        metadata: { articleId: 'a1', materialCount: 2 },
      }),
    )
  })

  it('addMaterials 空数组不记录日志', async () => {
    prisma.article.findUnique.mockResolvedValue(articleRecord)
    await service.addMaterials('a1', { materialIds: [] })
    expect(operationLogs.record).not.toHaveBeenCalled()
  })

  it('removeMaterial 成功时记录移除日志（target 为素材）', async () => {
    prisma.articleMaterial.deleteMany.mockResolvedValue({ count: 1 })
    await service.removeMaterial('a1', 'm1')
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'workbench',
        action: 'delete',
        targetType: 'material',
        targetId: 'm1',
      }),
    )
  })

  it('setCoverImages 成功时记录更新日志', async () => {
    prisma.mediaFile.findMany.mockResolvedValue([{ id: 'f1', kind: 'image' }])
    prisma.article.update.mockResolvedValue({
      ...articleRecord,
      coverImageIds: ['f1'],
    })
    await service.setCoverImages('a1', { mediaFileIds: ['f1'] })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        module: 'workbench',
        action: 'update',
        targetType: 'article',
        targetId: 'a1',
      }),
    )
  })
})
