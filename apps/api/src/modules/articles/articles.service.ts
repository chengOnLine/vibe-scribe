import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import {
  ArticleStatus,
  ArticleSourceMode,
  OperationActorType,
} from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import type { PageResult } from '../../common/response'
import type { CreateArticleDto } from './dto/create-article.dto'
import type { UpdateArticleDto } from './dto/update-article.dto'
import type { ArticleQueryDto } from './dto/article-query.dto'

/** 文章关联数据 */
const articleInclude = {
  _count: { select: { materials: true } },
  materials: {
    include: {
      material: {
        include: { files: { orderBy: { sortOrder: 'asc' as const } } },
      },
    },
  },
}

/** 按 coverImageIds 填充封面图片详情 */
async function fillCoverImages<T extends { coverImageIds?: unknown }>(
  prisma: PrismaService,
  records: T[],
): Promise<(T & { coverImages: unknown[] })[]> {
  const ids = records.flatMap((r) =>
    Array.isArray(r.coverImageIds) ? (r.coverImageIds as string[]) : [],
  )
  const files = ids.length
    ? await prisma.mediaFile.findMany({ where: { id: { in: ids } } })
    : []
  const map = new Map(files.map((f) => [f.id, f]))
  return records.map((r) => ({
    ...r,
    coverImages: (Array.isArray(r.coverImageIds) ? r.coverImageIds : [])
      .map((id: string) => map.get(id))
      .filter(Boolean),
  }))
}

@Injectable()
export class ArticlesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly operationLogs: OperationLogsService,
  ) {}

  async create(dto: CreateArticleDto) {
    const hasContent = [
      dto.title,
      dto.topic,
      dto.angle,
      dto.summary,
      dto.tags?.length ? 'tags' : undefined,
    ].some((v) => typeof v === 'string' ? v?.length : v)
    if (!hasContent) {
      throw new BadRequestException({
        message: '标题/话题/角度/摘要/标签至少填一项',
        field: 'title',
      })
    }
    const article = await this.prisma.article.create({
      data: {
        title: dto.title ?? null,
        topic: dto.topic ?? null,
        angle: dto.angle ?? null,
        summary: dto.summary ?? null,
        tags: dto.tags?.length ? dto.tags : undefined,
        strategyId: dto.strategyId ?? null,
        styleId: dto.styleId ?? null,
        status: ArticleStatus.Idea,
        sourceMode: ArticleSourceMode.Manual,
      },
      include: articleInclude,
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'create',
      targetType: 'article',
      targetId: article.id,
      targetTitle: article.title,
      summary: `创建文章：${article.title}`,
    })
    return article
  }

  async findPage(query: ArticleQueryDto): Promise<PageResult<unknown>> {
    const { page = 1, pageSize = 20, keyword, status, timeRange } = query
    const where = {
      ...(keyword
        ? {
            OR: [
              { title: { contains: keyword } },
              { summary: { contains: keyword } },
              { body: { contains: keyword } },
              { topic: { contains: keyword } },
            ],
          }
        : {}),
      ...(status ? { status } : {}),
      ...(timeRange ? { updatedAt: { gte: this.timeRangeStart(timeRange) } } : {}),
    }
    const [rawItems, total] = await Promise.all([
      this.prisma.article.findMany({
        where,
        include: articleInclude,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.article.count({ where }),
    ])
    const items = await fillCoverImages(this.prisma, rawItems)
    return { items: items.map((i) => this.toViewModel(i)), total, page, pageSize }
  }

  async findOne(id: string) {
    const record = await this.prisma.article.findUnique({
      where: { id },
      include: articleInclude,
    })
    if (!record) throw new NotFoundException('文章不存在')
    const [filled] = await fillCoverImages(this.prisma, [record])
    return this.toViewModel(filled, true)
  }

  async update(id: string, dto: UpdateArticleDto) {
    await this.findOne(id)
    const { tags, ...rest } = dto
    const updated = await this.prisma.article.update({
      where: { id },
      data: {
        ...rest,
        ...(tags ? { tags } : {}),
      },
      include: articleInclude,
    })
    const [filled] = await fillCoverImages(this.prisma, [updated])
    const view = this.toViewModel(filled, true)
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'update',
      targetType: 'article',
      targetId: id,
      targetTitle: updated.title,
      summary: `更新文章：${updated.title}`,
    })
    return view
  }

  /** 归档：记录归档前状态 */
  async archive(id: string) {
    const record = await this.findOne(id)
    if (record.status === ArticleStatus.Archived) return record
    const updated = await this.prisma.article.update({
      where: { id },
      data: { status: ArticleStatus.Archived, archivedFromStatus: record.status as string },
      include: articleInclude,
    })
    const [filled] = await fillCoverImages(this.prisma, [updated])
    const view = this.toViewModel(filled, true)
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'archive',
      targetType: 'article',
      targetId: id,
      targetTitle: record.title as string | null,
      metadata: { archivedFromStatus: record.status },
      summary: `归档文章：${record.title}`,
    })
    return view
  }

  /** 恢复：回到归档前状态（缺省草稿） */
  async restore(id: string) {
    const record = await this.findOne(id)
    if (record.status !== ArticleStatus.Archived) return record
    const target = record.archivedFromStatus ?? ArticleStatus.Draft
    const updated = await this.prisma.article.update({
      where: { id },
      data: { status: target, archivedFromStatus: null },
      include: articleInclude,
    })
    const [filled] = await fillCoverImages(this.prisma, [updated])
    const view = this.toViewModel(filled, true)
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'restore',
      targetType: 'article',
      targetId: id,
      targetTitle: record.title as string | null,
      metadata: { restoredFromStatus: record.status },
      summary: `恢复文章：${record.title}`,
    })
    return view
  }

  async remove(id: string) {
    const record = await this.findOne(id)
    await this.prisma.article.delete({ where: { id } })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'delete',
      targetType: 'article',
      targetId: id,
      targetTitle: record.title as string | null,
      summary: `删除文章：${record.title}`,
    })
    return { deleted: true }
  }

  private timeRangeStart(range: 'today' | '7d' | '30d'): Date {
    const now = new Date()
    const days = range === 'today' ? 1 : range === '7d' ? 7 : 30
    return new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
  }

  /** Prisma 记录 → 前端视图 */
  private toViewModel(
    record: Record<string, unknown> & {
      tags?: unknown
      coverImageIds?: unknown
      _count?: { materials?: number }
      materials?: {
        usageType: string
        material: {
          id: string
          title: string
          type: string
          description?: string | null
          summary?: string | null
          files?: unknown[]
        }
      }[]
      coverImages?: unknown[]
    },
    withMaterials = false,
  ) {
    const { tags, coverImageIds, _count, materials, coverImages, ...rest } = record
    const view: Record<string, unknown> = {
      ...rest,
      tags: Array.isArray(tags) ? tags : [],
      coverImageIds: Array.isArray(coverImageIds) ? coverImageIds : [],
      coverImages: coverImages ?? [],
      referencedMaterialCount: _count?.materials ?? 0,
    }
    if (withMaterials && materials) {
      view.referencedMaterials = materials.map((m) => ({
        id: m.material.id,
        materialId: m.material.id,
        title: m.material.title,
        type: m.material.type,
        summary: m.material.summary ?? m.material.description ?? null,
        usageType: m.usageType,
        mediaFiles: m.material.files ?? [],
      }))
    }
    return view
  }
}
