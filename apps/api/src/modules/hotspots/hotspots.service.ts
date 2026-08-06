import { Injectable, NotFoundException } from '@nestjs/common'
import { MaterialSourceType, MaterialStatus, MaterialType } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import type { PageResult } from '../../common/response'
import type { HotspotQueryDto } from './dto/hotspot-query.dto'
import type { ConvertHotspotsDto } from './dto/convert-hotspots.dto'
import type { CiteHotspotsDto } from './dto/cite-hotspots.dto'

const hotspotInclude = {
  source: { select: { name: true } },
}

@Injectable()
export class HotspotsService {
  constructor(private readonly prisma: PrismaService) {}

  async findPage(query: HotspotQueryDto): Promise<PageResult<unknown>> {
    const { page = 1, pageSize = 20, keyword, sourceId, timeRange, sort } = query
    const where = {
      ...(keyword
        ? {
            OR: [
              { title: { contains: keyword } },
              { summary: { contains: keyword } },
              { keyword: { contains: keyword } },
            ],
          }
        : {}),
      ...(sourceId ? { sourceId } : {}),
      ...(timeRange
        ? { collectedAt: { gte: this.timeRangeStart(timeRange).toISOString() } }
        : {}),
    }
    const [rawItems, total] = await Promise.all([
      this.prisma.hotspot.findMany({
        where,
        include: hotspotInclude,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy:
          sort === 'heat_desc'
            ? [{ heatScore: 'desc' }, { createdAt: 'desc' }]
            : { createdAt: 'desc' },
      }),
      this.prisma.hotspot.count({ where }),
    ])
    // 附带是否已转素材（materialId）
    const materials = await this.prisma.material.findMany({
      where: { hotspotId: { in: rawItems.map((h) => h.id) } },
      select: { hotspotId: true, id: true },
    })
    const materialByHotspot = new Map(materials.map((m) => [m.hotspotId, m.id]))
    const items = rawItems.map((h) => this.toViewModel(h, materialByHotspot.get(h.id) ?? null))
    return { items, total, page, pageSize }
  }

  async findOne(id: string) {
    const record = await this.prisma.hotspot.findUnique({
      where: { id },
      include: hotspotInclude,
    })
    if (!record) throw new NotFoundException('热点不存在')
    const material = await this.prisma.material.findFirst({
      where: { hotspotId: id },
      select: { id: true },
    })
    return this.toViewModel(record, material?.id ?? null)
  }

  /** 热点转素材：按 hotspotId 去重，命中复用 */
  async convertToMaterials(dto: ConvertHotspotsDto) {
    const materialIds: string[] = []
    for (const hotspotId of dto.hotspotIds) {
      const hotspot = await this.prisma.hotspot.findUnique({ where: { id: hotspotId } })
      if (!hotspot) throw new NotFoundException(`热点不存在: ${hotspotId}`)

      const existing = await this.prisma.material.findFirst({
        where: { hotspotId, status: { not: MaterialStatus.Archived } },
      })
      if (existing) {
        materialIds.push(existing.id)
        continue
      }
      const created = await this.prisma.material.create({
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
      materialIds.push(created.id)
    }
    return { materialIds }
  }

  /** 引用到工作台：先转素材（去重），再建引用；articleId 空则新建文章 */
  async citeToWorkbench(dto: CiteHotspotsDto) {
    const { materialIds } = await this.convertToMaterials({ hotspotIds: dto.hotspotIds })
    // 取首个热点标题作为新文章标题（若未指定 articleId）
    const firstHotspot = dto.hotspotIds.length
      ? await this.prisma.hotspot.findUnique({
          where: { id: dto.hotspotIds[0] },
        })
      : null

    return this.prisma.$transaction(async (tx) => {
      let articleId = dto.articleId
      if (!articleId) {
        const article = await tx.article.create({
          data: {
            title: firstHotspot?.title ?? null,
            topic: firstHotspot?.title ?? null,
            status: 'idea',
            sourceMode: 'radar_selected',
          },
        })
        articleId = article.id
      } else {
        const article = await tx.article.findUnique({ where: { id: articleId } })
        if (!article) throw new NotFoundException('文章不存在')
      }
      for (const materialId of materialIds) {
        await tx.articleMaterial.upsert({
          where: {
            articleId_materialId_usageType: { articleId, materialId, usageType: 'reference' },
          },
          update: {},
          create: { articleId, materialId, usageType: 'reference' },
        })
      }
      return { articleId, materialIds }
    })
  }

  private timeRangeStart(range: 'today' | '3d' | '7d'): Date {
    const now = new Date()
    const days = range === 'today' ? 1 : range === '3d' ? 3 : 7
    return new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
  }

  private toViewModel(
    record: Record<string, unknown> & {
      keywords?: unknown
      source?: { name: string } | null
    },
    materialId: string | null,
  ) {
    const { keywords, source, content, ...rest } = record
    return {
      ...rest,
      keywords: Array.isArray(keywords) ? keywords : keywords ? [keywords] : [],
      summary: rest.summary ?? null,
      body: content ?? null,
      sourceName: source?.name ?? rest.sourceText ?? null,
      sourceUrl: rest.sourceUrl ?? null,
      materialId,
    }
  }
}
