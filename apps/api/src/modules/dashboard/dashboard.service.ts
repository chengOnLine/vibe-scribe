import { randomUUID } from 'crypto'
import { Injectable } from '@nestjs/common'
import {
  ArticleSourceMode,
  ArticleStatus,
  MaterialStatus,
  MaterialSourceType,
  MaterialType,
  OpportunityVerificationStatus,
  PublishingPlatform,
} from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { AIService } from '../ai/ai.service'
import { HotspotsService } from '../hotspots/hotspots.service'
import type { RefreshRecommendationsDto } from './dto/refresh-recommendations.dto'

const OPP_PREFIX = 'opp-'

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
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: opportunityInclude,
        }),
      ])
    const recommendations = opportunities.length
      ? opportunities.map((item) => this.mapOpportunity(item))
      : await this.buildLegacyRecommendations({
          strategy: currentStrategy ?? null,
          limit: 10,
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
    const limit = dto.limit ?? 5
    const warnings: string[] = []
    let hotspots = await this.loadCandidateHotspots()
    const sourceCount = new Set(hotspots.map((item) => item.sourceId).filter(Boolean)).size
    if (hotspots.length < 3 || sourceCount < 2) {
      try {
        await this.hotspots.collect({}, { skipEnrich: true })
        hotspots = await this.loadCandidateHotspots()
      } catch (error) {
        warnings.push(`热点补采失败：${(error as Error).message}`)
      }
    }

    const recommendation = await this.ai.recommendStructuredOpportunities({
      strategy: strategy
        ? { id: strategy.id, name: strategy.name, angles: strategy.angles }
        : null,
      hotspots: hotspots.map((item) => ({
        id: item.id,
        title: item.title,
        heatScore: item.heatScore,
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
    return { items: created.map((item) => this.mapOpportunity(item)) }
  }

  async startWriting(recommendationId: string) {
    if (!recommendationId.startsWith(OPP_PREFIX)) {
      return this.startWritingFromOpportunity(recommendationId)
    }

    return this.startWritingFromLegacyHotspot(recommendationId)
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
        strategy: { include: { platformStyles: true } },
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
      const styleByPlatform = new Map(
        opportunity.strategy?.platformStyles.map((item) => [
          item.platform,
          item.styleId,
        ]) ?? [],
      )
      await tx.articleVariant.createMany({
        data: Object.values(PublishingPlatform).map((platform) => ({
          articleId: article.id,
          platform,
          styleId: styleByPlatform.get(platform) ?? null,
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
      return { articleId: article.id, materialIds: [materialId] }
    })
  }

  private loadCandidateHotspots() {
    return this.prisma.hotspot.findMany({
      where: { status: 'active' },
      orderBy: [{ heatScore: 'desc' }, { createdAt: 'desc' }],
      take: 30,
    })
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
    const hotspots = await this.loadCandidateHotspots()
    const strategy = opts.strategy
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
