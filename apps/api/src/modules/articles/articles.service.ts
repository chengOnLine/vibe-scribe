import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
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
import type { CreateArticleGroupDto } from './dto/article-group.dto'
import type { UpdateArticleGroupDto } from './dto/article-group.dto'
import type { SetArticleGroupsDto } from './dto/article-group.dto'
import type { BatchDeleteDto } from './dto/batch-article.dto'
import type { BatchSetGroupsDto } from './dto/batch-article.dto'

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
  groupMembers: { select: { groupId: true } },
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
    const { page = 1, pageSize = 20, keyword, status, timeRange, groupId } = query
    const where = {
      ...(groupId ? { groupMembers: { some: { groupId } } } : {}),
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

  async listGroups() {
    const groups = await this.prisma.articleGroup.findMany({
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { members: true } } },
    })
    return groups.map((group) => this.toGroupView(group))
  }

  async createGroup(dto: CreateArticleGroupDto) {
    const name = dto.name.trim()
    await this.assertGroupNameAvailable(name)
    const group = await this.prisma.articleGroup.create({
      data: { name, color: dto.color ?? null },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'create_group',
      targetType: 'article_group',
      targetId: group.id,
      targetTitle: name,
      summary: `创建分组：${name}`,
    })
    return this.toGroupView(group)
  }

  async updateGroup(id: string, dto: UpdateArticleGroupDto) {
    if (dto.name === undefined && dto.color === undefined) {
      throw new BadRequestException('至少提供一个字段')
    }
    const existing = await this.prisma.articleGroup.findUnique({ where: { id } })
    if (!existing) throw new NotFoundException('分组不存在')
    const name = dto.name?.trim()
    if (name !== undefined) await this.assertGroupNameAvailable(name, id)
    const updated = await this.prisma.articleGroup.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(dto.color !== undefined ? { color: dto.color } : {}),
      },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'update_group',
      targetType: 'article_group',
      targetId: id,
      targetTitle: updated.name,
      summary: `更新分组：${updated.name}`,
    })
    return this.toGroupView(updated)
  }

  async deleteGroup(id: string) {
    const existing = await this.prisma.articleGroup.findUnique({ where: { id } })
    if (!existing) throw new NotFoundException('分组不存在')
    await this.prisma.articleGroup.delete({ where: { id } })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'delete_group',
      targetType: 'article_group',
      targetId: id,
      targetTitle: existing.name,
      summary: `删除分组：${existing.name}`,
    })
    return { deleted: true }
  }

  async setArticleGroups(articleId: string, dto: SetArticleGroupsDto) {
    const article = await this.prisma.article.findUnique({ where: { id: articleId } })
    if (!article) throw new NotFoundException('文章不存在')
    const groupIds = Array.from(new Set(dto.groupIds))
    if (groupIds.length) {
      const found = await this.prisma.articleGroup.count({ where: { id: { in: groupIds } } })
      if (found !== groupIds.length) throw new BadRequestException('包含不存在的分组')
    }
    await this.prisma.$transaction([
      this.prisma.articleGroupMember.deleteMany({ where: { articleId } }),
      this.prisma.articleGroupMember.createMany({
        data: groupIds.map((groupId) => ({ articleId, groupId })),
      }),
    ])
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'set_article_groups',
      targetType: 'article',
      targetId: articleId,
      targetTitle: article.title,
      metadata: { groupIds },
      summary: `设置文章分组（${groupIds.length} 个）`,
    })
    return { articleId, groupIds }
  }

  async batchDelete(dto: BatchDeleteDto) {
    const ids = Array.from(new Set(dto.ids))
    if (!ids.length) throw new BadRequestException('至少选择一个文章')
    const result = await this.prisma.article.deleteMany({
      where: { id: { in: ids } },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'batch_delete',
      targetType: 'article',
      metadata: { ids },
      summary: `批量删除文章（${result.count} 篇）`,
    })
    return { deleted: result.count }
  }

  async batchSetGroups(dto: BatchSetGroupsDto) {
    const ids = Array.from(new Set(dto.ids))
    if (!ids.length) throw new BadRequestException('至少选择一个文章')
    const groupIds = Array.from(new Set(dto.groupIds))
    if (groupIds.length) {
      const found = await this.prisma.articleGroup.count({ where: { id: { in: groupIds } } })
      if (found !== groupIds.length) throw new BadRequestException('包含不存在的分组')
    }
    await this.prisma.$transaction([
      this.prisma.articleGroupMember.deleteMany({
        where: { articleId: { in: ids } },
      }),
      this.prisma.articleGroupMember.createMany({
        data: ids.flatMap((articleId) =>
          groupIds.map((groupId) => ({ articleId, groupId })),
        ),
      }),
    ])
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'batch_set_groups',
      targetType: 'article',
      metadata: { ids, groupIds },
      summary: `批量设置文章分组（${ids.length} 篇，${groupIds.length} 组）`,
    })
    return { affected: ids.length }
  }

  /**
   * 批量导入 Markdown 文档为文章：
   * - 首个 `# ` 标题行作为文章标题与话题，正文保留完整 Markdown
   * - 无标题行时用文件名（去扩展名）作标题
   */
  async importMarkdownFiles(files: Express.Multer.File[]) {
    if (!files.length) throw new BadRequestException('请至少选择一个 md 文件')
    let imported = 0
    for (const file of files) {
      const content = file.buffer.toString('utf-8')
      const title = this.parseMarkdownTitle(content, file.originalname)
      await this.prisma.article.create({
        data: {
          title,
          topic: title,
          body: content,
          status: ArticleStatus.Idea,
          sourceMode: ArticleSourceMode.Manual,
        },
      })
      imported += 1
    }
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'import_md',
      targetType: 'article',
      metadata: { count: imported },
      summary: `导入 Markdown 文章（${imported} 篇）`,
    })
    return { imported }
  }

  /** 从 md 内容提取首个 `# ` 标题；无则用文件名（去扩展名） */
  private parseMarkdownTitle(content: string, fallback: string): string {
    const heading = content.match(/^#\s+(.+?)\s*$/m)?.[1]?.trim()
    if (heading) return heading.slice(0, 255)
    const baseName = fallback.replace(/\.(md|markdown)$/i, '')
    return baseName.slice(0, 255) || '未命名文章'
  }

  private async assertGroupNameAvailable(name: string, excludeId?: string) {
    const normalized = name.trim().toLowerCase()
    const groups = await this.prisma.articleGroup.findMany({
      where: excludeId ? { id: { not: excludeId } } : {},
      select: { id: true, name: true },
    })
    const clash = groups.find((g) => g.name.trim().toLowerCase() === normalized)
    if (clash) throw new ConflictException('分组已存在')
  }

  private toGroupView(group: {
    id: string
    name: string
    color?: string | null
    createdAt: Date
    updatedAt: Date
    _count?: { members?: number }
  }) {
    return {
      id: group.id,
      name: group.name,
      color: group.color ?? null,
      createdAt: group.createdAt.toISOString(),
      updatedAt: group.updatedAt.toISOString(),
      articleCount: group._count?.members ?? 0,
    }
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
      groupMembers?: { groupId: string }[]
    },
    withMaterials = false,
  ) {
    const { tags, coverImageIds, _count, materials, coverImages, groupMembers, ...rest } = record
    const view: Record<string, unknown> = {
      ...rest,
      tags: Array.isArray(tags) ? tags : [],
      coverImageIds: Array.isArray(coverImageIds) ? coverImageIds : [],
      coverImages: coverImages ?? [],
      referencedMaterialCount: _count?.materials ?? 0,
      groupIds: (groupMembers ?? []).map((m: { groupId: string }) => m.groupId),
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
