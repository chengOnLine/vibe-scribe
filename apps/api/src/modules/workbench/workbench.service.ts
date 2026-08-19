import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { Prisma } from '@prisma/client'
import {
  AiMessageRole,
  AiMessageStatus,
  ArticleSourceMode,
  ArticleStatus,
  ArticleVersionSource,
  CommonConfigStatus,
  GenerationAction,
  GenerationStatus,
  GenerationTargetType,
  MaterialSourceType,
  MaterialStatus,
  MaterialType,
  ModelPurpose,
  OperationActorType,
  RewriteChangeType,
  type RewriteDiffBlock,
  RewriteProposalStatus,
  type AiDraftResult,
} from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { AIService } from '../ai/ai.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import { transitionArticleStatus } from '../articles/article-status'
import type { SaveWorkbenchDto } from './dto/save-workbench.dto'
import type { AddWorkbenchMaterialDto } from './dto/add-workbench-material.dto'
import type { UpdateCoverImagesDto } from './dto/cover-images.dto'
import type { GenerateDraftDto } from './dto/generate-draft.dto'
import type { CreateAiDraftDto } from './dto/create-ai-draft.dto'
import type { CreateRewriteProposalDto } from './dto/create-rewrite-proposal.dto'
import type { ApplyRewriteProposalDto } from './dto/apply-rewrite-proposal.dto'
import {
  assembleRewrite,
  buildRewriteBlocks,
  hashMarkdown,
  normalizeMarkdown,
} from './markdown-rewrite'

/** 工作台关联数据 */
const workbenchInclude = {
  materials: {
    include: {
      material: {
        include: { files: { orderBy: { sortOrder: 'asc' as const } } },
      },
    },
  },
}

@Injectable()
export class WorkbenchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIService,
    private readonly operationLogs: OperationLogsService,
  ) {}

  /** 打开工作台文章 */
  async getArticle(
    articleId: string,
    prisma: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const article = await prisma.article.findUnique({
      where: { id: articleId },
      include: workbenchInclude,
    })
    if (!article) throw new NotFoundException('文章不存在')
    return this.resolveView(article, prisma)
  }

  /** 创建空文章（工作台新建） */
  async createArticle(payload: { title?: string; summary?: string }) {
    const article = await this.prisma.article.create({
      data: {
        title: payload.title ?? null,
        summary: payload.summary ?? null,
        status: ArticleStatus.Idea,
      },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'workbench',
      action: 'create',
      targetType: 'article',
      targetId: article.id,
      targetTitle: article.title ?? null,
      summary: '创建工作台文章',
    })
    return { articleId: article.id }
  }

  /**
   * 从推荐、热点或手动选择的素材直接创建文章并生成初稿。
   * 风格与模型是本次任务的显式配置，不从内容策略推导。
   */
  async createAiDraft(dto: CreateAiDraftDto): Promise<AiDraftResult> {
    const style = await this.prisma.styleProfile.findUnique({
      where: { id: dto.styleId },
    })
    if (!style || style.status !== 'active') {
      throw new BadRequestException({ message: '所选风格不可用', field: 'styleId' })
    }

    const model = await this.prisma.modelConfig.findUnique({
      where: { id: dto.modelId },
    })
    if (
      !model ||
      model.status !== CommonConfigStatus.Active ||
      !this.supportsAiDraftModel(model)
    ) {
      throw new BadRequestException({
        message: '所选模型不可用于 AI 起稿',
        field: 'modelId',
      })
    }

    const hasSource = Boolean(
      dto.recommendationId || dto.hotspotIds?.length || dto.materialIds?.length,
    )
    if (!hasSource) {
      throw new BadRequestException('至少选择一个推荐、热点或素材来源')
    }

    let title: string | null = null
    let angle: string | null = null
    let summary: string | null = null
    let strategyId: string | null = null
    let sourceMode: ArticleSourceMode = ArticleSourceMode.Manual
    const hotspots: Array<Record<string, any>> = []

    if (dto.recommendationId) {
      const recommendation = await this.prisma.creationOpportunity.findUnique({
        where: { id: dto.recommendationId },
        include: { strategy: true, hotspots: { include: { hotspot: true } } },
      })
      if (!recommendation) throw new NotFoundException('推荐不存在')
      title = recommendation.title
      angle = recommendation.angle
      summary = recommendation.reason ?? null
      strategyId = recommendation.strategyId ?? null
      sourceMode = ArticleSourceMode.StrategyHotspot
      hotspots.push(...(recommendation.hotspots ?? []).map((item: any) => item.hotspot))
    }

    if (dto.hotspotIds?.length) {
      sourceMode = dto.recommendationId
        ? sourceMode
        : ArticleSourceMode.RadarSelected
      for (const hotspotId of dto.hotspotIds) {
        const hotspot = await this.prisma.hotspot.findUnique({ where: { id: hotspotId } })
        if (!hotspot) throw new NotFoundException('热点不存在')
        hotspots.push(hotspot)
      }
      title = title ?? hotspots[0]?.title ?? null
    }

    const directMaterials = dto.materialIds?.length
      ? ((await this.prisma.material.findMany({
          where: { id: { in: dto.materialIds } },
        })) ?? [])
      : []
    if (directMaterials.length !== (dto.materialIds?.length ?? 0)) {
      throw new NotFoundException('素材不存在')
    }
    title = title ?? directMaterials[0]?.title ?? null

    // 素材/文章/引用与 AI 生成在同一事务内：AI 失败整体回滚，不留残留文章
    // AI 调用最长 180s，事务默认 5s 超时会先中止事务（Transaction already closed），
    // 导致 AI 成功后写 trace/版本仍 500 且整体回滚——必须显式放宽事务超时
    return this.prisma.$transaction(
      async (tx) => {
      const materialIds = new Set<string>(directMaterials.map((material) => material.id))
      for (const hotspot of Array.from(new Map(hotspots.map((item) => [item.id, item])).values())) {
        const existing = await tx.material.findFirst({
          where: { hotspotId: hotspot.id, status: { not: MaterialStatus.Archived } },
        })
        const material =
          existing ??
          (await tx.material.create({
            data: {
              type: MaterialType.Article,
              title: hotspot.title,
              keyword: hotspot.keyword ?? hotspot.title,
              keywords: Array.isArray(hotspot.keywords)
                ? hotspot.keywords
                : [hotspot.keyword ?? hotspot.title],
              body: hotspot.content,
              aiSummary: hotspot.summary,
              sourceType: MaterialSourceType.HotspotRadar,
              hotspotId: hotspot.id,
              sourceId: hotspot.sourceId,
              sourceText: hotspot.sourceText,
              originalUrl: hotspot.sourceUrl,
              collectedAt: hotspot.collectedAt,
              status: MaterialStatus.Active,
            },
          }))
        materialIds.add(material.id)
      }

      const article = await tx.article.create({
        data: {
          title,
          topic: title,
          angle,
          summary,
          strategyId,
          styleId: style.id,
          sourceMode,
          status: ArticleStatus.Idea,
        },
      })

      for (const materialId of materialIds) {
        await tx.articleMaterial.upsert({
          where: {
            articleId_materialId_usageType: {
              articleId: article.id,
              materialId,
              usageType: 'reference',
            },
          },
          update: {},
          create: {
            articleId: article.id,
            materialId,
            usageType: 'reference',
            addedBy: 'user',
          },
        })
      }

      const generated = await this.generateDraft(article.id, {
        styleId: style.id,
        modelId: model.id,
        instruction: dto.instruction,
      }, tx)
      await tx.article.update({
        where: { id: article.id },
        data: {
          title: generated.title,
          body: generated.body,
          summary: generated.summary,
          tags: generated.keywords,
          styleId: style.id,
          status: ArticleStatus.Draft,
        },
      })

      return {
        articleId: article.id,
        materialIds: [...materialIds],
        generationTraceId: generated.generationTraceId,
      }
      },
      { timeout: 5 * 60 * 1000 },
    )
  }

  /** 自动保存：按状态机推进状态 */
  async save(articleId: string, dto: SaveWorkbenchDto) {
    const existing = await this.prisma.article.findUnique({ where: { id: articleId } })
    if (!existing) throw new NotFoundException('文章不存在')

    const hasBody = typeof dto.body === 'string' && dto.body.trim().length > 0
    const nextStatus = dto.status
      ? (dto.status as ArticleStatus)
      : transitionArticleStatus(existing.status, 'save', hasBody)
    await this.validateStyle(dto.styleId)

    const updated = await this.prisma.article.update({
      where: { id: articleId },
      data: {
        title: dto.title !== undefined ? dto.title : existing.title,
        body: dto.body !== undefined ? dto.body : existing.body,
        summary: dto.summary !== undefined ? dto.summary : existing.summary,
        tags:
          dto.tags !== undefined
            ? dto.tags
            : (existing.tags as string[] | null) ?? undefined,
        coverImageIds:
          dto.coverImageIds !== undefined
            ? dto.coverImageIds
            : (existing.coverImageIds as string[] | null) ?? undefined,
        styleId: dto.styleId !== undefined ? dto.styleId : existing.styleId,
        status: nextStatus,
      },
      include: workbenchInclude,
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'workbench',
      action: 'save_draft',
      targetType: 'article',
      targetId: articleId,
      targetTitle: existing.title ?? null,
      detail: { status: nextStatus },
      summary: `保存工作台：${updated.title}`,
    })
    return this.resolveView(updated)
  }

  /** 保存为草稿 */
  async saveDraft(articleId: string, dto: SaveWorkbenchDto) {
    return this.save(articleId, { ...dto, status: ArticleStatus.Draft })
  }

  /** 标记完成：校验标题与正文非空 */
  async complete(articleId: string, dto: SaveWorkbenchDto) {
    const existing = await this.prisma.article.findUnique({ where: { id: articleId } })
    if (!existing) throw new NotFoundException('文章不存在')
    const title = dto.title?.trim()
    const body = dto.body?.trim()
    if (!title) {
      throw new BadRequestException({ message: '标记完成前请填写标题', field: 'title' })
    }
    if (!body) {
      throw new BadRequestException({ message: '标记完成前正文不能为空', field: 'body' })
    }
    await this.validateStyle(dto.styleId)
    const updated = await this.prisma.article.update({
      where: { id: articleId },
      data: {
        title,
        body: dto.body,
        summary: dto.summary ?? undefined,
        tags: dto.tags ?? undefined,
        coverImageIds: dto.coverImageIds ?? undefined,
        styleId: dto.styleId !== undefined ? dto.styleId : existing.styleId,
        status: ArticleStatus.Completed,
      },
      include: workbenchInclude,
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'workbench',
      action: 'complete_article',
      targetType: 'article',
      targetId: articleId,
      targetTitle: title,
      summary: `标记完成：${title}`,
    })
    return this.resolveView(updated)
  }

  /** 添加引用素材 */
  async addMaterials(articleId: string, dto: AddWorkbenchMaterialDto) {
    await this.getArticle(articleId)
    await this.prisma.$transaction(
      dto.materialIds.map((materialId) =>
        this.prisma.articleMaterial.upsert({
          where: {
            articleId_materialId_usageType: {
              articleId,
              materialId,
              usageType: 'reference',
            },
          },
          update: {},
          create: { articleId, materialId, usageType: 'reference' },
        }),
      ),
    )
    if (dto.materialIds.length > 0) {
      await this.operationLogs.record({
        actorType: OperationActorType.User,
        module: 'workbench',
        action: 'cite_material',
        targetType: 'material',
        targetId: dto.materialIds[0],
        metadata: { articleId, materialCount: dto.materialIds.length },
        summary: `添加素材引用（${dto.materialIds.length} 个）`,
      })
    }
    return this.getArticle(articleId)
  }

  /** 移除引用素材 */
  async removeMaterial(articleId: string, materialId: string) {
    await this.prisma.articleMaterial.deleteMany({
      where: { articleId, materialId, usageType: 'reference' },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'workbench',
      action: 'delete',
      targetType: 'material',
      targetId: materialId,
      metadata: { articleId },
      summary: `移除素材引用：${materialId}`,
    })
    return { removed: true }
  }

  /** 设置封面图片：最多 6 张，且必须为图片类型 */
  async setCoverImages(articleId: string, dto: UpdateCoverImagesDto) {
    if (dto.mediaFileIds.length > 6) {
      throw new BadRequestException({ message: '封面图片最多 6 张', field: 'mediaFileIds' })
    }
    const files = await this.prisma.mediaFile.findMany({
      where: { id: { in: dto.mediaFileIds } },
    })
    if (files.length !== dto.mediaFileIds.length) {
      throw new BadRequestException({ message: '存在无效的媒体文件', field: 'mediaFileIds' })
    }
    const hasVideo = files.some((f) => f.kind === 'video')
    if (hasVideo) {
      throw new BadRequestException({ message: '封面必须是图片，不能包含视频', field: 'mediaFileIds' })
    }
    const updated = await this.prisma.article.update({
      where: { id: articleId },
      data: { coverImageIds: dto.mediaFileIds },
      include: workbenchInclude,
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'workbench',
      action: 'update',
      targetType: 'article',
      targetId: articleId,
      summary: '更新封面图',
      detail: { count: dto.mediaFileIds.length },
    })
    return this.resolveView(updated)
  }

  /**
   * AI 根据素材生成初稿（Phase 3 前为 mock）：
   * 返回标题/正文/摘要/关键词，写入 GenerationTrace，不覆盖用户未确认内容
   */
  async generateDraft(
    articleId: string,
    dto: GenerateDraftDto,
    prisma: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const view = await this.getArticle(articleId, prisma)
    const article = view.article as unknown as {
      title?: string | null
      status: ArticleStatus
      summary?: string | null
      tags?: string[]
      strategyId?: string | null
      styleId?: string | null
    }
    const referencedMaterials = view.referencedMaterials as
      | { title: string }[]
      | undefined
    const materialRows =
      (await prisma.articleMaterial.findMany({
        where: { articleId, usageType: 'reference' },
        include: { material: true },
      })) ?? []
    const materialTitles = (materialRows.length
      ? materialRows.map(({ material }) => material.title)
      : (referencedMaterials ?? []).map((m) => m.title)
    ).join('、')
    const materialContext = materialRows
      .slice(0, 12)
      .map(({ material }, index) => {
        const materialSummary = material.aiSummary ?? material.description
        return [
          `${index + 1}. ${material.title}`,
          materialSummary ? `摘要：${materialSummary.slice(0, 500)}` : '',
          material.body ? `正文：${material.body.slice(0, 1500)}` : '',
          material.originalUrl ? `来源：${material.originalUrl}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      })
      .join('\n\n')

    // 策略与风格上下文（可选）
    const strategy = article.strategyId
      ? await prisma.contentStrategy.findUnique({
          where: { id: article.strategyId },
        })
      : null
    const style = article.styleId
      ? await prisma.styleProfile.findUnique({
          where: { id: article.styleId },
        })
      : null
    const strategyPrompt = strategy
      ? `策略：${strategy.name}；目标人群：${strategy.audience}${
          strategy.angles ? `；建议角度：${strategy.angles}` : ''
        }`
      : null

    const generated = await this.ai.generateArticle({
      articleId,
      title: article.title,
      summary: article.summary,
      tags: article.tags,
      materialTitles,
      materialContext,
      strategyPrompt,
      stylePrompt: style?.prompt ?? null,
      modelId: dto.modelId ?? null,
      instruction: dto.instruction ?? null,
    })
    const canonicalTitle = article.title?.trim() ? article.title : generated.title

    const trace = await prisma.generationTrace.create({
      data: {
        targetType: GenerationTargetType.Article,
        targetId: articleId,
        action: GenerationAction.GenerateDraft,
        modelConfigId: generated.modelConfigId ?? dto.modelId ?? null,
        requestSnapshot: {
          strategyId: dto.strategyId ?? article.strategyId ?? null,
          styleId: dto.styleId ?? article.styleId ?? null,
          instruction: dto.instruction ?? null,
          materialTitles,
          materialContext,
        },
        responseSnapshot: { bodyLength: generated.body.length },
        status: GenerationStatus.Success,
      },
    })

    // 记录版本
    const version = await prisma.articleVersion.create({
      data: {
        articleId,
        title: canonicalTitle,
        body: generated.body,
        source: ArticleVersionSource.AiGenerate,
        generationTraceId: trace.id,
      },
    })

    // AI 生成成功后进入草稿（正文非空）
    if (article.status === ArticleStatus.Idea || article.status === ArticleStatus.ReadyToDraft) {
      await prisma.article.update({
        where: { id: articleId },
        data: { status: ArticleStatus.Draft, title: canonicalTitle },
      })
    }

    await this.operationLogs.record({
      actorType: OperationActorType.Ai,
      module: 'workbench',
      action: 'generate_draft',
      targetType: 'article',
      targetId: articleId,
      targetTitle: article.title ?? null,
      traceId: trace.id,
      metadata: { versionId: version.id },
      summary: 'AI 生成初稿',
    })

    return {
      title: canonicalTitle,
      body: generated.body,
      summary: generated.summary,
      keywords: generated.keywords,
      generationTraceId: trace.id,
    }
  }

  async getAssistantState(articleId: string) {
    const article = await this.prisma.article.findUnique({ where: { id: articleId } })
    if (!article) throw new NotFoundException('文章不存在')
    const [conversation, pendingProposal] = await Promise.all([
      this.prisma.articleAiConversation.findUnique({
        where: { articleId },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
      }),
      this.prisma.articleRewriteProposal.findFirst({
        where: { articleId, status: 'pending' },
        orderBy: { createdAt: 'desc' },
      }),
    ])
    return {
      messages: conversation?.messages ?? [],
      pendingProposal: pendingProposal
        ? {
            ...pendingProposal,
            diffBlocks: Array.isArray(pendingProposal.diffBlocks)
              ? pendingProposal.diffBlocks
              : [],
          }
        : null,
    }
  }

  async getRewriteProposal(articleId: string, proposalId: string) {
    const proposal = await this.prisma.articleRewriteProposal.findFirst({
      where: { id: proposalId, articleId },
    })
    if (!proposal) throw new NotFoundException('改稿提案不存在')
    return {
      ...proposal,
      diffBlocks: Array.isArray(proposal.diffBlocks) ? proposal.diffBlocks : [],
    }
  }

  async createRewriteProposal(articleId: string, dto: CreateRewriteProposalDto) {
    const article = await this.prisma.article.findUnique({
      where: { id: articleId },
      include: workbenchInclude,
    })
    if (!article) throw new NotFoundException('文章不存在')
    if (article.status === ArticleStatus.Archived) {
      throw new BadRequestException('归档文章不能使用 AI 改写')
    }

    const baseMarkdown = normalizeMarkdown(article.body ?? '')
    if (hashMarkdown(baseMarkdown) !== dto.baseBodyHash) {
      throw new ConflictException('文章内容已变化，请刷新后重试')
    }

    const pending = await this.prisma.articleRewriteProposal.findFirst({
      where: { articleId, status: RewriteProposalStatus.Pending },
      select: { id: true },
    })
    if (pending) throw new ConflictException('请先处理当前改稿提案')

    const conversation = await this.prisma.articleAiConversation.upsert({
      where: { articleId },
      update: {},
      create: { articleId },
    })
    await this.prisma.articleAiMessage.create({
      data: {
        conversationId: conversation.id,
        role: AiMessageRole.User,
        content: dto.instruction,
      },
    })

    const style = article.styleId
      ? await this.prisma.styleProfile.findUnique({ where: { id: article.styleId } })
      : null
    const materials = article.materials.map(({ material }) => ({
      title: material.title,
      summary: material.aiSummary ?? material.description,
      excerpt: (material.body ?? '').slice(0, 1500),
      sourceUrl: material.originalUrl,
    }))

    try {
      const result = await this.ai.rewriteArticle({
        articleId,
        markdown: baseMarkdown,
        instruction: dto.instruction,
        modelId: dto.modelId,
        materials,
        style:
          style?.status === 'active'
            ? { id: style.id, name: style.name, prompt: style.prompt }
            : null,
      })
      const diffBlocks = buildRewriteBlocks(baseMarkdown, result.markdown)
      const trace = await this.prisma.generationTrace.create({
        data: {
          targetType: GenerationTargetType.Article,
          targetId: articleId,
          action: GenerationAction.Rewrite,
          modelConfigId: result.modelConfigId,
          requestSnapshot: {
            instruction: dto.instruction,
            baseBodyHash: dto.baseBodyHash,
            materialIds: article.materials.map(({ materialId }) => materialId),
            styleId: style?.id ?? null,
            stylePrompt: style?.prompt ?? null,
          },
          responseSnapshot: {
            bodyLength: result.markdown.length,
            blockCount: diffBlocks.length,
          },
          status: GenerationStatus.Success,
        },
      })
      const proposal = await this.prisma.articleRewriteProposal.create({
        data: {
          articleId,
          baseBodyHash: dto.baseBodyHash,
          baseUpdatedAt: article.updatedAt,
          baseMarkdown,
          proposedMarkdown: result.markdown,
          diffBlocks: diffBlocks as unknown as Prisma.InputJsonValue,
          styleId: style?.id ?? null,
          modelConfigId: result.modelConfigId,
          generationTraceId: trace.id,
        },
      })
      await this.prisma.articleAiMessage.create({
        data: {
          conversationId: conversation.id,
          role: AiMessageRole.Assistant,
          content: `已生成 ${
            diffBlocks.filter((block) => block.changeType !== RewriteChangeType.Unchanged).length
          } 个变化块，请审阅。`,
          proposalId: proposal.id,
          contextSnapshot: { styleId: style?.id ?? null, modelId: result.modelConfigId },
        },
      })
      return { ...proposal, diffBlocks }
    } catch (error) {
      await this.recordRewriteFailure(articleId, conversation.id, dto, error)
      throw error
    }
  }

  async applyRewriteProposal(
    articleId: string,
    proposalId: string,
    dto: ApplyRewriteProposalDto,
  ) {
    const applied = await this.prisma.$transaction(async (tx) => {
      const proposal = await tx.articleRewriteProposal.findUnique({
        where: { id: proposalId },
      })
      if (!proposal || proposal.articleId !== articleId) {
        throw new NotFoundException('改稿提案不存在')
      }
      if (proposal.status !== RewriteProposalStatus.Pending) {
        throw new BadRequestException('改稿提案已处理')
      }
      const article = await tx.article.findUnique({ where: { id: articleId } })
      if (!article) throw new NotFoundException('文章不存在')
      if (
        dto.baseBodyHash !== proposal.baseBodyHash ||
        hashMarkdown(article.body ?? '') !== proposal.baseBodyHash ||
        article.updatedAt.getTime() !== proposal.baseUpdatedAt.getTime()
      ) {
        throw new ConflictException('文章内容已变化，请基于最新正文重新生成')
      }

      const blocks = proposal.diffBlocks as unknown as RewriteDiffBlock[]
      const body = assembleRewrite(blocks, dto.acceptedBlockIds)
      const updated = await tx.article.update({
        where: { id: articleId },
        data: { body, status: ArticleStatus.Draft },
        include: workbenchInclude,
      })
      const version = await tx.articleVersion.create({
        data: {
          articleId,
          title: updated.title,
          body,
          source: ArticleVersionSource.AiRewrite,
          generationTraceId: proposal.generationTraceId,
        },
      })
      await tx.articleRewriteProposal.update({
        where: { id: proposalId },
        data: { status: RewriteProposalStatus.Applied, appliedAt: new Date() },
      })
      return { updated, versionId: version.id }
    })
    await this.operationLogs.record({
      actorType: OperationActorType.Ai,
      module: 'workbench',
      action: 'apply_rewrite',
      targetType: 'article',
      targetId: articleId,
      metadata: { proposalId, versionId: applied.versionId },
      summary: '应用 AI 改稿提案',
    })
    return { workbench: await this.resolveView(applied.updated), versionId: applied.versionId }
  }

  async rejectRewriteProposal(articleId: string, proposalId: string) {
    const result = await this.prisma.articleRewriteProposal.updateMany({
      where: {
        id: proposalId,
        articleId,
        status: RewriteProposalStatus.Pending,
      },
      data: { status: RewriteProposalStatus.Rejected },
    })
    if (result.count !== 1) throw new BadRequestException('改稿提案不存在或已处理')
    return { rejected: true }
  }

  /** 填充封面图片详情（coverImageIds → media_files 记录）后再转视图 */
  private async resolveView(
    record: Record<string, unknown> & { coverImageIds?: unknown },
    prisma: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const ids = (Array.isArray(record.coverImageIds)
      ? record.coverImageIds
      : []) as string[]
    const files = ids.length
      ? await prisma.mediaFile.findMany({ where: { id: { in: ids } } })
      : []
    // Prisma findMany 不保证按 `in` 参数顺序返回，需按 coverImageIds 顺序重排，
    // 否则封面拖拽排序后视图会回到数据库原生顺序（表现为「拖过去又恢复了」）
    const byId = new Map(files.map((f) => [f.id, f]))
    const ordered = ids
      .map((id) => byId.get(id))
      .filter((f): f is NonNullable<typeof f> => Boolean(f))
    return this.toViewModel({ ...record, coverImages: ordered })
  }

  private async validateStyle(styleId?: string | null) {
    if (!styleId) return
    const style = await this.prisma.styleProfile.findUnique({ where: { id: styleId } })
    if (!style || style.status !== 'active') {
      throw new BadRequestException({ message: '所选风格不可用', field: 'styleId' })
    }
  }

  /** 顶部标题是文章唯一标题，兼容清理历史正文开头的重复一级标题。 */
  private stripLeadingMarkdownTitle(markdown: string): string {
    return markdown
      .replace(/^\uFEFF?\s*#(?!#)\s+.+?(?:\r?\n|$)\s*/, '')
      .trim()
  }

  private supportsAiDraftModel(model: { purposes?: unknown }) {
    const purposes = Array.isArray(model.purposes) ? model.purposes : []
    return (
      purposes.includes(ModelPurpose.GenerateDraft) ||
      purposes.includes(ModelPurpose.General)
    )
  }

  private async recordRewriteFailure(
    articleId: string,
    conversationId: string,
    dto: CreateRewriteProposalDto,
    error: unknown,
  ) {
    const errorMessage =
      error instanceof Error ? error.message.slice(0, 1000) : 'AI 改写失败'
    await this.prisma.generationTrace.create({
      data: {
        targetType: GenerationTargetType.Article,
        targetId: articleId,
        action: GenerationAction.Rewrite,
        modelConfigId: dto.modelId ?? null,
        requestSnapshot: {
          instruction: dto.instruction,
          baseBodyHash: dto.baseBodyHash,
        },
        status: GenerationStatus.Failed,
        errorMessage,
      },
    })
    await this.prisma.articleAiMessage.create({
      data: {
        conversationId,
        role: AiMessageRole.Assistant,
        content: '本次改稿失败，请检查模型配置后重试。',
        status: AiMessageStatus.Failed,
        errorMessage,
      },
    })
  }

  private toViewModel(
    record: Record<string, unknown> & {
      tags?: unknown
      coverImageIds?: unknown
      coverImages?: unknown[]
      materials?: {
        usageType: string
        material: {
          id: string
          title: string
          type: string
          description?: string | null
          files?: unknown[]
        }
      }[]
    },
  ) {
    const { tags, coverImageIds, materials, coverImages, ...rest } = record
    const body =
      typeof rest.body === 'string'
        ? this.stripLeadingMarkdownTitle(rest.body)
        : rest.body
    return {
      article: {
        ...rest,
        body,
        tags: Array.isArray(tags) ? tags : [],
        coverImageIds: Array.isArray(coverImageIds) ? coverImageIds : [],
        referencedMaterialCount: materials?.length ?? 0,
      },
      referencedMaterials: (materials ?? []).map((m) => ({
        id: m.material.id,
        materialId: m.material.id,
        title: m.material.title,
        type: m.material.type,
        summary: m.material.description ?? null,
        usageType: m.usageType,
        mediaFiles: m.material.files ?? [],
      })),
      coverImages: coverImages ?? [],
    }
  }
}
