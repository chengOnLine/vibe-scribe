import { Injectable } from '@nestjs/common'
import { ArticleStatus, ArticleSourceMode, MaterialStatus, MaterialSourceType, MaterialType } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import type { RefreshRecommendationsDto } from './dto/refresh-recommendations.dto'

/** 推荐对象前缀：recommendationId = opp-{hotspotId} */
const OPP_PREFIX = 'opp-'

export interface Opportunity {
  id: string
  hotspotId: string
  title: string
  angle: string
  reason: string
  score: number
  strategyId: string | null
  strategyName: string | null
  hotspotCount: number
  createdAt: string
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /** 首页概览 + 推荐 */
  async summary() {
    const currentStrategy = await this.prisma.contentStrategy.findFirst({
      where: { isCurrent: true, status: 'active' },
    })
    const [hotspotCount, materialCount, articleCount] = await Promise.all([
      this.prisma.hotspot.count({ where: { status: 'active' } }),
      this.prisma.material.count({ where: { status: MaterialStatus.Active } }),
      this.prisma.article.count({ where: { status: { not: ArticleStatus.Archived } } }),
    ])
    const recommendations = await this.buildRecommendations({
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

  /** 刷新推荐（基于当前/指定策略 + 热点规则生成） */
  async refreshRecommendations(dto: RefreshRecommendationsDto) {
    const strategy = dto.strategyIds?.length
      ? await this.prisma.contentStrategy.findFirst({
          where: { id: { in: dto.strategyIds }, status: 'active' },
          orderBy: { isCurrent: 'desc' },
        })
      : await this.prisma.contentStrategy.findFirst({
          where: { isCurrent: true, status: 'active' },
        })
    const recommendations = await this.buildRecommendations({
      strategy: strategy ?? null,
      limit: dto.limit ?? 10,
    })
    return { items: recommendations }
  }

  /** 从推荐进入创作：转素材 + 建文章 + 建引用 */
  async startWriting(recommendationId: string) {
    if (!recommendationId.startsWith(OPP_PREFIX)) {
      return { articleId: null, materialIds: [] }
    }
    const hotspotId = recommendationId.slice(OPP_PREFIX.length)
    const hotspot = await this.prisma.hotspot.findUnique({ where: { id: hotspotId } })
    if (!hotspot) return { articleId: null, materialIds: [] }

    // 热点转素材（去重）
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

  /** 规则生成推荐：热度过硬排序 + 与策略关键词重叠加分 */
  private async buildRecommendations(opts: {
    strategy: { id: string; name: string; audience: string; angles: string | null } | null
    limit: number
  }): Promise<Opportunity[]> {
    const hotspots = await this.prisma.hotspot.findMany({
      where: { status: 'active' },
      orderBy: [{ heatScore: 'desc' }, { createdAt: 'desc' }],
      take: 30,
    })
    const strategy = opts.strategy
    const keywords = [strategy?.name ?? '', strategy?.angles ?? '']
      .join(' ')
      .split(/[\s,，/、]/)
      .filter(Boolean)

    const scored = hotspots.map((h) => {
      let score = h.heatScore ?? 50
      const hotspotKw = (h.keywords as string[] | null) ?? [h.keyword]
      const overlap = keywords.filter((k) =>
        hotspotKw.some((kw) => kw.includes(k) || k.includes(kw)),
      ).length
      score += overlap * 8
      return {
        hotspot: h,
        score: Math.min(score, 99),
        overlap,
      }
    })

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, opts.limit)
      .map(({ hotspot, score, overlap }) => ({
        id: `${OPP_PREFIX}${hotspot.id}`,
        hotspotId: hotspot.id,
        title: hotspot.title,
        angle: overlap > 0 && strategy?.angles
          ? `${strategy.angles.split(/[\s,，/、]/)[0]}：${hotspot.title}`
          : `结合当前热点提炼创作角度：${hotspot.title}`,
        reason: overlap > 0
          ? `与策略关键词匹配 ${overlap} 项，热点热度 ${hotspot.heatScore ?? '-'}`
          : `当前热点热度 ${hotspot.heatScore ?? '-'}，可作选题参考`,
        score,
        strategyId: strategy?.id ?? null,
        strategyName: strategy?.name ?? null,
        hotspotCount: 1,
        createdAt: new Date().toISOString(),
      }))
  }
}
