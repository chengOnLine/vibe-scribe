import { randomUUID } from 'crypto'
import { Injectable } from '@nestjs/common'
import {
  ArticleSourceMode,
  ArticleStatus,
  MaterialStatus,
  MaterialSourceType,
  MaterialType,
  OpportunityVerificationStatus,
  OperationActorType,
  PublishingPlatform,
} from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { AIService } from '../ai/ai.service'
import { HotspotsService } from '../hotspots/hotspots.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import type { RefreshRecommendationsDto } from './dto/refresh-recommendations.dto'

const OPP_PREFIX = 'opp-'
const DASHBOARD_RECOMMENDATION_LIMIT = 5
const HOTSPOT_CANDIDATE_POOL_LIMIT = 200
const MIN_RELEVANT_HOTSPOTS = 30
const AI_HOTSPOT_LIMIT = 50
const MAX_SINGLE_SOURCE_RATIO = 0.6

const STRATEGY_STOP_WORDS = new Set([
  '内容',
  '热点',
  '行动',
  '指南',
  '影响',
  '实验',
  '新手',
  '当前',
  '策略',
  '创作',
  '工作',
])

const RELEVANCE_MODES = new Set(['loose', 'standard', 'strict'])

const opportunityInclude = {
  strategy: true,
  hotspots: { include: { hotspot: true } },
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIService,
    private readonly hotspots: HotspotsService,
    private readonly operationLogs: OperationLogsService,
  ) {}

  async summary() {
    const currentStrategy = await this.prisma.contentStrategy.findFirst({
      where: { isCurrent: true, status: 'active' },
    })
    const [hotspotCount, materialCount, articleCount, opportunities] =
      await Promise.all([
        this.prisma.hotspot.count({ where: { status: 'active' } }),
        this.prisma.material.count({ where: { status: MaterialStatus.Active } }),
        this.prisma.article.count({
          where: { status: { not: ArticleStatus.Archived } },
        }),
        this.prisma.creationOpportunity.findMany({
          where: this.buildOpportunityScope(currentStrategy ?? null),
          orderBy: { createdAt: 'desc' },
          take: DASHBOARD_RECOMMENDATION_LIMIT,
          include: opportunityInclude,
        }),
      ])
    const relevantOpportunities = this.filterRelevantOpportunityRecords(
      opportunities,
      currentStrategy ?? null,
    )
    const recommendations = relevantOpportunities.length
      ? relevantOpportunities.map((item) => this.mapOpportunity(item))
      : await this.buildLegacyRecommendations({
          strategy: currentStrategy ?? null,
          limit: DASHBOARD_RECOMMENDATION_LIMIT,
        })
    return {
      currentStrategyName: currentStrategy?.name ?? null,
      hotspotCount,
      materialCount,
      articleCount,
      opportunityCount: recommendations.length,
      recommendations,
    }
  }

  async refreshRecommendations(dto: RefreshRecommendationsDto) {
    const strategy = dto.strategyIds?.length
      ? await this.prisma.contentStrategy.findFirst({
          where: { id: { in: dto.strategyIds }, status: 'active' },
          orderBy: { isCurrent: 'desc' },
        })
      : await this.prisma.contentStrategy.findFirst({
          where: { isCurrent: true, status: 'active' },
        })
    const limit = Math.min(dto.limit ?? DASHBOARD_RECOMMENDATION_LIMIT, DASHBOARD_RECOMMENDATION_LIMIT)
    const warnings: string[] = []
    await this.resetRecommendationOpportunities(strategy ?? null)
    let hotspots = await this.loadRelevantCandidateHotspots(strategy ?? null)
    const sourceCount = new Set(hotspots.map((item) => item.sourceId).filter(Boolean)).size
    if (hotspots.length < MIN_RELEVANT_HOTSPOTS || sourceCount < 2) {
      try {
        await this.hotspots.collect(
          {},
          { skipEnrich: true, actorType: OperationActorType.System },
        )
        hotspots = await this.loadRelevantCandidateHotspots(strategy ?? null)
      } catch (error) {
        warnings.push(`热点补采失败：${(error as Error).message}`)
      }
    }

    if (!hotspots.length) {
      await this.operationLogs.record({
        actorType: OperationActorType.User,
        module: 'dashboard',
        action: 'refresh_recommendations',
        targetType: 'recommendation',
        metadata: { generatedCount: 0 },
        summary: '刷新推荐：无可用热点',
      })
      return { items: [] }
    }

    const aiHotspots = this.selectHotspotsForAi(hotspots)
    const recommendation = await this.ai.recommendStructuredOpportunities({
      strategy: strategy
        ? {
            id: strategy.id,
            name: strategy.name,
            industry: strategy.industry,
            description: strategy.description,
            audience: strategy.audience,
            businessGoal: strategy.businessGoal,
            painPoints: strategy.painPoints,
            angles: strategy.angles,
            tone: strategy.tone,
            includeKeywords: strategy.includeKeywords,
            excludeKeywords: strategy.excludeKeywords,
            relevanceMode: strategy.relevanceMode,
          }
        : null,
      hotspots: aiHotspots.map((item) => ({
        id: item.id,
        title: item.title,
        keyword: item.keyword,
        keywords: item.keywords,
        summary: item.summary,
        sourceText: item.sourceText,
        heatScore: item.heatScore,
        collectedAt: item.collectedAt,
      })),
      limit,
    })
    const byId = new Map(hotspots.map((item) => [item.id, item]))
    const batchId = randomUUID()
    const created = []
    for (const item of recommendation.items) {
      const evidence = item.hotspots.filter((hotspot) => byId.has(hotspot.hotspotId))
      if (!evidence.length) continue
      created.push(
        await this.prisma.creationOpportunity.create({
          data: {
            batchId,
            title: item.title,
            angle: item.angle,
            reason: item.reason,
            score: item.score,
            verificationStatus: recommendation.degraded
              ? OpportunityVerificationStatus.Degraded
              : OpportunityVerificationStatus.Verified,
            degraded: recommendation.degraded,
            strategyId: strategy?.id ?? null,
            ...(strategy ? { styleSnapshot: { strategyName: strategy.name } } : {}),
            generationSnapshot: { source: recommendation.degraded ? 'rules' : 'ai' },
            warnings: [...warnings, ...recommendation.warnings],
            hotspots: {
              createMany: {
                data: evidence.map((hotspot) => ({
                  hotspotId: hotspot.hotspotId,
                  role: hotspot.role,
                  relevanceScore: hotspot.relevanceScore,
                })),
              },
            },
          },
          include: opportunityInclude,
        }),
      )
    }
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'dashboard',
      action: 'refresh_recommendations',
      targetType: 'recommendation',
      metadata: {
        generatedCount: created.length,
        degradedCount: recommendation.degraded ? created.length : 0,
        ...(created.length ? { batchId } : {}),
      },
      summary: `刷新推荐：生成 ${created.length} 条`,
    })
    return { items: created.map((item) => this.mapOpportunity(item)) }
  }

  async startWriting(recommendationId: string) {
    const result = recommendationId.startsWith(OPP_PREFIX)
      ? await this.startWritingFromLegacyHotspot(recommendationId)
      : await this.startWritingFromOpportunity(recommendationId)

    if (result.articleId) {
      await this.operationLogs.record({
        actorType: OperationActorType.User,
        module: 'dashboard',
        action: 'start_writing_from_recommendation',
        targetType: 'recommendation',
        targetId: recommendationId,
        metadata: {
          articleId: result.articleId,
          materialIds: result.materialIds,
          reused: 'reused' in result ? result.reused : false,
        },
        summary: '从推荐开始创作',
      })
    }
    return result
  }

  private async startWritingFromOpportunity(opportunityId: string) {
    const existingArticle = await this.prisma.article.findUnique({
      where: { opportunityId },
    })
    if (existingArticle) {
      return {
        articleId: existingArticle.id,
        materialIds: [],
        variantPlatforms: Object.values(PublishingPlatform),
        reused: true,
      }
    }

    const opportunity = await this.prisma.creationOpportunity.findUnique({
      where: { id: opportunityId },
      include: {
        strategy: true,
        hotspots: { include: { hotspot: true } },
      },
    })
    if (!opportunity) return { articleId: null, materialIds: [] }

    const materialIds: string[] = []
    for (const evidence of opportunity.hotspots) {
      const hotspot = evidence.hotspot
      const existing = await this.prisma.material.findFirst({
        where: { hotspotId: hotspot.id, status: { not: MaterialStatus.Archived } },
      })
      const material = existing
        ? existing
        : await this.prisma.material.create({
            data: {
              type: MaterialType.Article,
              title: hotspot.title,
              keyword: hotspot.keyword,
              keywords: (hotspot.keywords as string[] | null) ?? [hotspot.keyword],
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
          })
      materialIds.push(material.id)
    }

    return this.prisma.$transaction(async (tx) => {
      const article = await tx.article.create({
        data: {
          opportunityId: opportunity.id,
          title: opportunity.title,
          topic: opportunity.title,
          angle: opportunity.angle,
          summary: opportunity.reason,
          status: ArticleStatus.Idea,
          sourceMode: ArticleSourceMode.StrategyHotspot,
          strategyId: opportunity.strategyId,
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
            addedBy: 'ai',
          },
        })
      }
      await tx.articleVariant.createMany({
        data: Object.values(PublishingPlatform).map((platform) => ({
          articleId: article.id,
          platform,
          styleId: null,
          generationStatus: 'pending',
        })),
      })
      return {
        articleId: article.id,
        materialIds,
        variantPlatforms: Object.values(PublishingPlatform),
        reused: false,
      }
    })
  }

  private async startWritingFromLegacyHotspot(recommendationId: string) {
    if (!recommendationId.startsWith(OPP_PREFIX)) {
      return { articleId: null, materialIds: [] }
    }
    const hotspotId = recommendationId.slice(OPP_PREFIX.length)
    const hotspot = await this.prisma.hotspot.findUnique({ where: { id: hotspotId } })
    if (!hotspot) return { articleId: null, materialIds: [] }

    const existing = await this.prisma.material.findFirst({
      where: { hotspotId, status: { not: MaterialStatus.Archived } },
    })
    const materialId = existing
      ? existing.id
      : (
          await this.prisma.material.create({
            data: {
              type: MaterialType.Article,
              title: hotspot.title,
              keyword: hotspot.keyword,
              keywords: (hotspot.keywords as string[] | null) ?? [hotspot.keyword],
              body: hotspot.content,
              aiSummary: hotspot.summary,
              sourceType: MaterialSourceType.HotspotRadar,
              hotspotId,
              sourceId: hotspot.sourceId,
              sourceText: hotspot.sourceText,
              originalUrl: hotspot.sourceUrl,
              collectedAt: hotspot.collectedAt,
              status: MaterialStatus.Active,
            },
          })
        ).id

    return this.prisma.$transaction(async (tx) => {
      const article = await tx.article.create({
        data: {
          title: hotspot.title,
          topic: hotspot.title,
          summary: hotspot.summary,
          status: ArticleStatus.Idea,
          sourceMode: ArticleSourceMode.StrategyHotspot,
        },
      })
      await tx.articleMaterial.upsert({
        where: {
          articleId_materialId_usageType: {
            articleId: article.id,
            materialId,
            usageType: 'reference',
          },
        },
        update: {},
        create: { articleId: article.id, materialId, usageType: 'reference' },
      })
      return { articleId: article.id, materialIds: [materialId], reused: !!existing }
    })
  }

  private loadCandidateHotspots() {
    return this.prisma.hotspot.findMany({
      where: { status: 'active' },
      orderBy: { createdAt: 'desc' },
      take: HOTSPOT_CANDIDATE_POOL_LIMIT,
    })
  }

  private selectHotspotsForAi(hotspots: any[]) {
    const selected = hotspots.slice(0, AI_HOTSPOT_LIMIT)
    if (selected.length < AI_HOTSPOT_LIMIT) return selected

    const maxPerSource = Math.floor(AI_HOTSPOT_LIMIT * MAX_SINGLE_SOURCE_RATIO)
    const remaining = hotspots.slice(AI_HOTSPOT_LIMIT)
    const sourceCount = (items: any[], sourceId: string) =>
      items.filter((item) => item.sourceId === sourceId).length

    for (const sourceId of new Set<string>(
      selected.map((item) => item.sourceId).filter(Boolean),
    )) {
      while (sourceCount(selected, sourceId) > maxPerSource) {
        const replacementIndex = remaining.findIndex(
          (item) => item.sourceId && item.sourceId !== sourceId,
        )
        if (replacementIndex < 0) break
        let selectedIndex = -1
        for (let index = selected.length - 1; index >= 0; index -= 1) {
          if (selected[index].sourceId === sourceId) {
            selectedIndex = index
            break
          }
        }
        if (selectedIndex < 0) break
        selected[selectedIndex] = remaining.splice(replacementIndex, 1)[0]
      }
    }
    return selected
  }

  private async loadRelevantCandidateHotspots(strategy: any | null) {
    const hotspots = await this.loadCandidateHotspots()
    return this.filterRelevantHotspots(hotspots, strategy)
  }

  private filterRelevantHotspots(hotspots: any[], strategy: any | null) {
    if (!strategy) return hotspots
    const config = this.getStrategyRelevanceConfig(strategy)
    return hotspots
      .map((hotspot) => ({
        hotspot,
        relevanceScore: this.scoreHotspotRelevance(hotspot, strategy, config),
      }))
      .filter((item) => this.passesRelevanceMode(item.relevanceScore, config.mode))
      .sort((a, b) => {
        if (b.relevanceScore !== a.relevanceScore) {
          return b.relevanceScore - a.relevanceScore
        }
        const heatDifference =
          (b.hotspot.heatScore ?? 0) - (a.hotspot.heatScore ?? 0)
        if (heatDifference !== 0) return heatDifference
        return b.hotspot.createdAt.getTime() - a.hotspot.createdAt.getTime()
      })
      .map((item) => item.hotspot)
  }

  private filterRelevantOpportunityRecords(records: any[], strategy: any | null) {
    if (!strategy) return records
    const config = this.getStrategyRelevanceConfig(strategy)
    return records.filter((record) =>
      record.hotspots?.some(
        (item: any) =>
          this.passesRelevanceMode(
            this.scoreHotspotRelevance(item.hotspot, strategy, config),
            config.mode,
          ),
      ),
    )
  }

  private buildOpportunityScope(strategy: any | null) {
    return strategy ? { strategyId: strategy.id } : { strategyId: null }
  }

  private resetRecommendationOpportunities(strategy: any | null) {
    return this.prisma.creationOpportunity.deleteMany({
      where: this.buildOpportunityScope(strategy),
    })
  }

  private scoreHotspotRelevance(
    hotspot: any,
    strategy: any,
    config = this.getStrategyRelevanceConfig(strategy),
  ) {
    const hotspotText = this.normalizeText(
      [
        hotspot.title,
        hotspot.keyword,
        Array.isArray(hotspot.keywords) ? hotspot.keywords.join(' ') : '',
        hotspot.summary,
        hotspot.sourceText,
      ]
        .filter(Boolean)
        .join(' '),
    )
    if (config.excludeKeywords.some((keyword) => hotspotText.includes(keyword))) {
      return -1
    }
    const strategyText = this.normalizeText(
      [
        strategy.name,
        strategy.audience,
        strategy.angles,
        strategy.industry,
        strategy.businessGoal,
        strategy.painPoints,
        strategy.tone,
      ]
        .filter(Boolean)
        .join(' '),
    )
    const tokens = new Set(this.extractStrategyTokens(strategyText))
    let score = 0
    for (const token of tokens) {
      if (hotspotText.includes(token)) score += token.length >= 4 ? 2 : 1
    }
    for (const keyword of config.includeKeywords) {
      if (hotspotText.includes(keyword)) score += 2
    }
    return score
  }

  private getStrategyRelevanceConfig(strategy: any) {
    const mode =
      typeof strategy.relevanceMode === 'string' &&
      RELEVANCE_MODES.has(strategy.relevanceMode)
        ? strategy.relevanceMode
        : 'standard'
    return {
      includeKeywords: this.normalizeConfigKeywords(strategy.includeKeywords),
      excludeKeywords: this.normalizeConfigKeywords(strategy.excludeKeywords),
      mode,
    }
  }

  private normalizeConfigKeywords(value: unknown) {
    if (!Array.isArray(value)) return []
    return [
      ...new Set(
        value
          .filter((item): item is string => typeof item === 'string')
          .map((item) => this.normalizeText(item.trim()))
          .filter(Boolean),
      ),
    ]
  }

  private passesRelevanceMode(score: number, mode: string) {
    if (score <= 0) return false
    if (mode === 'strict') return score >= 2
    return true
  }

  private normalizeText(text: string) {
    return text.toLowerCase().replace(/\s+/g, ' ')
  }

  private extractStrategyTokens(text: string) {
    const matches = text.match(/[a-z0-9+#.]{2,}|[\u4e00-\u9fa5]{2,}/g) ?? []
    return matches.filter((token) => !STRATEGY_STOP_WORDS.has(token))
  }

  private mapOpportunity(record: any) {
    return {
      id: record.id,
      title: record.title,
      angle: record.angle,
      reason: record.reason ?? null,
      score: record.score,
      verificationStatus: record.verificationStatus,
      degraded: record.degraded,
      strategyId: record.strategyId ?? null,
      strategyName: record.strategy?.name ?? null,
      hotspotCount: record.hotspots.length,
      hotspots: record.hotspots.map((item: any) => ({
        id: item.hotspot.id,
        title: item.hotspot.title,
        sourceText: item.hotspot.sourceText ?? null,
        sourceUrl: item.hotspot.sourceUrl ?? null,
        collectedAt: item.hotspot.collectedAt ?? null,
        role: item.role,
        relevanceScore: item.relevanceScore,
      })),
      warnings: Array.isArray(record.warnings) ? record.warnings : [],
      createdAt: record.createdAt.toISOString(),
    }
  }

  private async buildLegacyRecommendations(opts: {
    strategy: { id: string; name: string; audience: string; angles: string | null } | null
    limit: number
  }) {
    const strategy = opts.strategy
    const hotspots = this.filterRelevantHotspots(
      await this.loadCandidateHotspots(),
      strategy,
    )
    return hotspots.slice(0, opts.limit).map((hotspot) => ({
      id: `${OPP_PREFIX}${hotspot.id}`,
      hotspotId: hotspot.id,
      title: hotspot.title,
      angle: strategy?.angles
        ? `${strategy.angles.split(/[\s,，/、]/)[0]}：${hotspot.title}`
        : `结合当前热点提炼创作角度：${hotspot.title}`,
      reason: `当前热点热度 ${hotspot.heatScore ?? '-'}，可作选题参考`,
      score: Math.min(hotspot.heatScore ?? 50, 99),
      verificationStatus: OpportunityVerificationStatus.NeedsReview,
      degraded: false,
      strategyId: strategy?.id ?? null,
      strategyName: strategy?.name ?? null,
      hotspotCount: 1,
      hotspots: [
        {
          id: hotspot.id,
          title: hotspot.title,
          sourceText: hotspot.sourceText ?? null,
          sourceUrl: hotspot.sourceUrl ?? null,
          collectedAt: hotspot.collectedAt ?? null,
          role: 'primary',
          relevanceScore: 70,
        },
      ],
      warnings: [],
      createdAt: new Date().toISOString(),
    }))
  }
}
