import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import {
  CommonConfigStatus,
  MaterialSourceType,
  MaterialStatus,
  MaterialType,
  OperationActorType,
  OperationResult,
} from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { AIService } from '../ai/ai.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import { COLLECTORS } from './collectors'
import type { PageResult } from '../../common/response'
import type { HotspotQueryDto } from './dto/hotspot-query.dto'
import type { ConvertHotspotsDto } from './dto/convert-hotspots.dto'
import type { CiteHotspotsDto } from './dto/cite-hotspots.dto'
import type { CollectHotspotsDto } from './dto/collect-hotspots.dto'

const hotspotInclude = {
  source: { select: { name: true } },
}

@Injectable()
export class HotspotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AIService,
    private readonly operationLogs: OperationLogsService,
  ) {}

  async findPage(query: HotspotQueryDto): Promise<PageResult<unknown>> {
    const { page = 1, pageSize = 20, keyword, sourceId, timeRange, sort } = query
    // 停用信源的历史热点不展示：未指定渠道时仅查启用信源 + 无归属（sourceId 为空）的热点
    const andConditions = []
    if (keyword) {
      andConditions.push({
        OR: [
          { title: { contains: keyword } },
          { summary: { contains: keyword } },
          { keyword: { contains: keyword } },
        ],
      })
    }
    if (!sourceId) {
      andConditions.push({
        OR: [{ source: { status: CommonConfigStatus.Active } }, { sourceId: null }],
      })
    }
    const where = {
      ...(andConditions.length ? { AND: andConditions } : {}),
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
    const items = rawItems.map((h) =>
      this.toViewModel(h, materialByHotspot.get(h.id) ?? null, false),
    )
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

  /** AI 补全单个热点（摘要/关键词），返回最新视图 */
  async enrichHotspot(id: string) {
    await this.ai.enrichHotspot(id)
    const view = await this.findOne(id)
    const title = (view as { title?: string }).title ?? id
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'hotspots',
      action: 'enrich_hotspot',
      targetType: 'hotspot',
      targetId: id,
      targetTitle: title,
      summary: `补全热点：${title}`,
    })
    return view
  }

  /**
   * 真实采集热点：按启用信源匹配采集器 → 拉取真实数据 → 按 sourceUrl 去重入库。
   * 摘要/正文取自来源（不伪造），缺失的摘要/关键词入库后由 AI 富化补全。
   * options.skipEnrich：定时任务模式跳过 AI 富化（热度刷新只关心采集与热度，不产生 AI 开销）
   * options.actorType：触发者类型（用户手动采集为 user，定时任务为 scheduled_task，系统自动补采为 system）
   */
  async collect(
    dto: CollectHotspotsDto,
    options?: { skipEnrich?: boolean; actorType?: OperationActorType },
  ) {
    const startedAtMs = Date.now()
    const skipEnrich = options?.skipEnrich ?? false
    const actorType = options?.actorType ?? OperationActorType.User
    const sources = await this.prisma.sourceConfig.findMany({
      where: {
        status: 'active',
        ...(dto.sourceIds?.length ? { id: { in: dto.sourceIds } } : {}),
      },
    })
    if (!sources.length) {
      await this.operationLogs.record({
        actorType,
        module: 'hotspots',
        action: 'collect_hotspots',
        targetType: 'hotspot',
        metadata: { collectedCount: 0, skippedCount: 0 },
        durationMs: Date.now() - startedAtMs,
        summary: '采集热点：新增 0 条，跳过 0 条重复',
      })
      return { collectedCount: 0, skippedCount: 0, message: '没有启用的信源' }
    }

    let collectedCount = 0
    let skippedCount = 0
    let attemptedSourceCount = 0
    let succeededSourceCount = 0
    const failedSources: Array<{ id: string; name: string; error: string }> = []
    const createdIds: string[] = []
    for (const source of sources) {
      const collector = COLLECTORS.find((c) => c.supports(source))
      if (!collector) continue
      attemptedSourceCount += 1

      let fetched: Awaited<ReturnType<typeof collector.collect>>
      try {
        fetched = await collector.collect(source, dto.keyword)
        succeededSourceCount += 1
      } catch (error) {
        // 单个信源失败不影响其他信源
        failedSources.push({
          id: source.id,
          name: source.name,
          error: error instanceof Error ? error.message : String(error),
        })
        continue
      }

      for (const item of fetched) {
        const exists = await this.prisma.hotspot.findFirst({
          where: { sourceUrl: item.sourceUrl },
        })
        if (exists) {
          // 已存在：热度刷新（仍在榜的新热度）+ 旧热点正文为空或纯文本、本次抓到 HTML → 升级正文 + 补封面
          const needsBodyUpgrade =
            item.body?.includes('<') && (!exists.content || !exists.content.includes('<'))
          const needsCover = Boolean(item.coverImage) && !exists.coverImage
          const needsHeat =
            item.heatScore !== undefined && item.heatScore !== exists.heatScore
          if (needsBodyUpgrade || needsCover || needsHeat) {
            await this.prisma.hotspot.update({
              where: { id: exists.id },
              data: {
                ...(needsBodyUpgrade ? { content: item.body } : {}),
                ...(needsCover ? { coverImage: item.coverImage } : {}),
                ...(needsHeat ? { heatScore: item.heatScore } : {}),
              },
            })
          }
          skippedCount += 1
          continue
        }
        const created = await this.prisma.hotspot.create({
          data: {
            type: 'article',
            title: item.title,
            keyword: item.keyword ?? this.fallbackKeyword(item.title),
            keywords: Array.from(
              new Set(
                [item.keyword, ...(item.keywords ?? []), item.author].filter(
                  (k): k is string => Boolean(k),
                ),
              ),
            ).slice(0, 5),
            summary: item.summary ?? null,
            content: item.body ?? null,
            coverImage: item.coverImage ?? null,
            sourceId: source.id,
            sourceText: item.sourceText,
            sourceUrl: item.sourceUrl,
            heatScore: item.heatScore ?? null,
            collectedAt: item.collectedAt,
            status: 'active',
          },
        })
        createdIds.push(created.id)
        collectedCount += 1
      }
    }
    if (attemptedSourceCount > 0 && succeededSourceCount === 0) {
      const message = '所有信源采集失败'
      await this.operationLogs.record({
        actorType,
        module: 'hotspots',
        action: 'collect_hotspots',
        targetType: 'hotspot',
        result: OperationResult.Failed,
        metadata: {
          collectedCount,
          skippedCount,
          failedSourceCount: failedSources.length,
          failedSources,
        },
        durationMs: Date.now() - startedAtMs,
        errorCode: 'HOTSPOT_COLLECT_FAILED',
        errorMessage: message,
        summary: `采集热点失败：${failedSources.length} 个信源失败`,
      })
      throw new BadRequestException(message)
    }
    // AI 富化缺失摘要/关键词的热点（并发 3，失败静默降级，不阻断采集）；定时刷新模式跳过
    if (!skipEnrich) await this.enrichInBatches(createdIds)
    const outcome = failedSources.length
      ? OperationResult.PartialSuccess
      : OperationResult.Success
    await this.operationLogs.record({
      actorType,
      module: 'hotspots',
      action: 'collect_hotspots',
      targetType: 'hotspot',
      result: outcome,
      metadata: {
        collectedCount,
        skippedCount,
        failedSourceCount: failedSources.length,
        failedSources,
      },
      durationMs: Date.now() - startedAtMs,
      summary: `采集热点：新增 ${collectedCount} 条，跳过 ${skippedCount} 条重复`,
    })
    return { collectedCount, skippedCount, outcome, failedSources }
  }

  /**
   * 清理无正文热点（被素材引用的保留，避免引用悬空）。
   * 无正文口径与采集升级分支一致：content 为空 / 纯文本（无 HTML 标签）均视为无正文。
   */
  async cleanupContentless() {
    const contentless = await this.prisma.hotspot.findMany({
      where: {
        OR: [
          { content: null },
          { content: '' },
          { content: { not: { contains: '<' } } },
        ],
      },
      select: { id: true },
    })
    const ids = contentless.map((h) => h.id)
    if (!ids.length) {
      await this.operationLogs.record({
        actorType: OperationActorType.User,
        module: 'hotspots',
        action: 'cleanup_hotspots',
        targetType: 'hotspot',
        metadata: { deletedCount: 0, skippedReferenced: 0 },
        summary: '清理无正文热点：删除 0 条，保留被引用 0 条',
      })
      return { deletedCount: 0, skippedReferenced: 0 }
    }

    const refs = await this.prisma.material.findMany({
      where: { hotspotId: { in: ids } },
      select: { hotspotId: true },
    })
    const referenced = new Set(refs.map((m) => m.hotspotId).filter(Boolean))
    const deletable = ids.filter((id) => !referenced.has(id))
    const { count } = await this.prisma.hotspot.deleteMany({
      where: { id: { in: deletable } },
    })
    const deletedCount = count
    const skippedReferenced = ids.length - deletable.length
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'hotspots',
      action: 'cleanup_hotspots',
      targetType: 'hotspot',
      metadata: { deletedCount, skippedReferenced },
      summary: `清理无正文热点：删除 ${deletedCount} 条，保留被引用 ${skippedReferenced} 条`,
    })
    return { deletedCount, skippedReferenced }
  }

  /** 并发富化热点：enrichHotspot 内部对已完整的热点早退，不重复写库 */
  private async enrichInBatches(ids: string[], concurrency = 3) {
    if (!ids.length) return
    let index = 0
    const workers = Array.from(
      { length: Math.min(concurrency, ids.length) },
      async () => {
        while (index < ids.length) {
          const id = ids[index]
          index += 1
          try {
            await this.ai.enrichHotspot(id)
          } catch {
            // AI 失败静默降级，不影响采集结果
          }
        }
      },
    )
    await Promise.all(workers)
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
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'hotspots',
      action: 'convert_hotspot_to_material',
      targetType: 'hotspot',
      metadata: { materialIds, affectedCount: materialIds.length },
      summary: `热点转素材：${materialIds.length} 条`,
    })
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

    const result = await this.prisma.$transaction(async (tx) => {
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
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'hotspots',
      action: 'cite_material',
      targetType: 'material',
      metadata: { articleId: result.articleId, materialIds: result.materialIds },
      summary: `热点引用到工作台：${result.materialIds.length} 条`,
    })
    return result
  }

  /** 采集热点无关键词时的兜底：取标题首个语义段 */
  private fallbackKeyword(title: string): string {
    const segment = title.split(/[丨|,，：:·。]/)[0]?.trim()
    return segment ? segment.slice(0, 20) : title.slice(0, 20)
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
    includeBody = true,
  ) {
    const { keywords, source, content, ...rest } = record
    return {
      ...rest,
      keywords: Array.isArray(keywords) ? keywords : keywords ? [keywords] : [],
      summary: rest.summary ?? null,
      // 列表页省略正文（HTML 正文可达数十 KB，分页列表 12 条仍过大），详情接口返回完整正文
      body: includeBody ? content ?? null : null,
      coverImage: rest.coverImage ?? null,
      sourceName: rest.sourceText ?? source?.name ?? null,
      sourceUrl: rest.sourceUrl ?? null,
      materialId,
    }
  }
}
