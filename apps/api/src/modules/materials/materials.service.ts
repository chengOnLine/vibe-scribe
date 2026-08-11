import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  MaterialSourceType,
  MaterialStatus,
  MaterialType,
  OperationActorType,
} from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import type { PageResult } from '../../common/response'
import type { CreateArticleMaterialDto } from './dto/create-article-material.dto'
import type { CreateMediaPackDto } from './dto/create-media-pack.dto'
import type { UpdateMaterialDto } from './dto/update-material.dto'
import type { MaterialQueryDto } from './dto/material-query.dto'
import type { CiteMaterialDto } from './dto/cite-material.dto'

/** 关键词数组 → 主搜索关键字（取首个）与 JSON 存储 */
function keywordsToData(keywords: string[] = []) {
  const normalized = [...new Set(keywords.map((k) => k.trim()).filter(Boolean))]
  const keyword = normalized[0] ?? ''
  return { keyword, keywords: normalized }
}

const materialInclude = {
  files: { orderBy: { sortOrder: 'asc' as const } },
  _count: { select: { articles: true } },
}

@Injectable()
export class MaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly operationLogs: OperationLogsService,
  ) {}

  /** 新建文章素材 */
  async createArticleMaterial(dto: CreateArticleMaterialDto) {
    const { keyword, keywords } = keywordsToData(dto.keywords)
    if (!keyword) {
      throw new BadRequestException({ message: '素材必须维护至少一个关键字', field: 'keywords' })
    }
    const material = await this.prisma.material.create({
      data: {
        type: MaterialType.Article,
        title: dto.title,
        description: dto.description ?? null,
        aiSummary: dto.aiSummary ?? null,
        body: dto.body,
        myThought: dto.myThought ?? null,
        keyword,
        keywords,
        sourceType: MaterialSourceType.ManualUpload,
        status: MaterialStatus.Active,
      },
      include: materialInclude,
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'materials',
      action: 'create_material',
      targetType: 'material',
      targetId: material.id,
      targetTitle: material.title,
      summary: `创建素材：${material.title}`,
      detail: { type: material.type, sourceType: material.sourceType },
    })
    return material
  }

  /** 新建媒体包：关联已上传文件 */
  async createMediaPack(dto: CreateMediaPackDto) {
    const { keyword, keywords } = keywordsToData(dto.keywords)
    if (!keyword) {
      throw new BadRequestException({ message: '素材必须维护至少一个关键字', field: 'keywords' })
    }
    if (!dto.mediaFileIds.length) {
      throw new BadRequestException({ message: '媒体包至少需要 1 个文件', field: 'mediaFileIds' })
    }
    const material = await this.prisma.$transaction(async (tx) => {
      const created = await tx.material.create({
        data: {
          type: MaterialType.MediaPack,
          title: dto.title,
          description: dto.description ?? null,
          keyword,
          keywords,
          sourceType: MaterialSourceType.ManualUpload,
          status: MaterialStatus.Active,
        },
      })
      await tx.mediaFile.updateMany({
        where: { id: { in: dto.mediaFileIds } },
        data: { materialId: created.id },
      })
      return tx.material.findUniqueOrThrow({
        where: { id: created.id },
        include: materialInclude,
      })
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'materials',
      action: 'create_material',
      targetType: 'material',
      targetId: material.id,
      targetTitle: material.title,
      summary: `创建媒体包：${material.title}`,
      detail: {
        type: 'media_pack',
        sourceType: 'manual_upload',
        fileCount: dto.mediaFileIds.length,
      },
    })
    return material
  }

  async findPage(query: MaterialQueryDto): Promise<PageResult<unknown>> {
    const { page = 1, pageSize = 20, keyword, type, status, source, timeRange } = query
    const where = {
      ...(keyword
        ? {
            OR: [
              { title: { contains: keyword } },
              { description: { contains: keyword } },
              { body: { contains: keyword } },
              { keyword: { contains: keyword } },
              { aiSummary: { contains: keyword } },
            ],
          }
        : {}),
      ...(type ? { type } : {}),
      ...(status ? { status } : {}),
      ...(source ? { sourceType: source } : {}),
      ...(timeRange ? { createdAt: { gte: this.timeRangeStart(timeRange) } } : {}),
    }
    const [items, total] = await Promise.all([
      this.prisma.material.findMany({
        where,
        include: materialInclude,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.material.count({ where }),
    ])
    return {
      items: items.map((i) => this.toViewModel(i)),
      total,
      page,
      pageSize,
    }
  }

  async findOne(id: string) {
    const record = await this.prisma.material.findUnique({
      where: { id },
      include: {
        ...materialInclude,
        articles: {
          include: { article: { select: { id: true, title: true } } },
        },
      },
    })
    if (!record) throw new NotFoundException('素材不存在')
    return this.toViewModel(record, true)
  }

  async update(id: string, dto: UpdateMaterialDto) {
    const existing = await this.prisma.material.findUnique({ where: { id } })
    if (!existing) throw new NotFoundException('素材不存在')

    const { mediaFileIds, ...rest } = dto
    let keywordData: { keyword?: string; keywords?: string[] } = {}
    if (dto.keywords) {
      const { keyword, keywords } = keywordsToData(dto.keywords)
      keywordData = { keyword, keywords }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (mediaFileIds && existing.type === MaterialType.MediaPack) {
        await tx.mediaFile.updateMany({
          where: { materialId: id },
          data: { materialId: null },
        })
        await tx.mediaFile.updateMany({
          where: { id: { in: mediaFileIds } },
          data: { materialId: id },
        })
      }
      const updated = await tx.material.update({
        where: { id },
        data: { ...rest, ...keywordData },
      })
      return tx.material.findUniqueOrThrow({
        where: { id: updated.id },
        include: materialInclude,
      })
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'materials',
      action: 'update_material',
      targetType: 'material',
      targetId: id,
      targetTitle: updated.title,
      summary: `更新素材：${updated.title}`,
      detail: { type: updated.type, sourceType: updated.sourceType },
    })
    return updated
  }

  /** 删除素材：被引用时返回 409 冲突，提示影响 */
  async remove(id: string) {
    const existing = await this.prisma.material.findUnique({
      where: { id },
      include: {
        articles: {
          include: { article: { select: { id: true, title: true } } },
        },
      },
    })
    if (!existing) throw new NotFoundException('素材不存在')
    if (existing.articles.length > 0) {
      const titles = existing.articles.map((a) => a.article.title ?? a.article.id)
      throw new ConflictException(
        `素材已被 ${existing.articles.length} 篇文章引用（${titles.slice(0, 3).join('、')}），请先解除引用或改用停用`,
      )
    }
    await this.prisma.material.delete({ where: { id } })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'materials',
      action: 'delete',
      targetType: 'material',
      targetId: id,
      targetTitle: existing.title,
      summary: `删除素材：${existing.title}`,
    })
    return { deleted: true }
  }

  /** 引用到工作台：articleId 为空时创建新文章 */
  async citeToWorkbench(id: string, dto: CiteMaterialDto) {
    const material = await this.prisma.material.findUnique({ where: { id } })
    if (!material) throw new NotFoundException('素材不存在')

    const result = await this.prisma.$transaction(async (tx) => {
      let articleId = dto.articleId
      if (!articleId) {
        const article = await tx.article.create({
          data: { title: material.title, status: 'idea' },
        })
        articleId = article.id
      } else {
        const article = await tx.article.findUnique({ where: { id: articleId } })
        if (!article) throw new NotFoundException('文章不存在')
      }
      await tx.articleMaterial.upsert({
        where: {
          articleId_materialId_usageType: {
            articleId,
            materialId: id,
            usageType: 'reference',
          },
        },
        update: {},
        create: { articleId, materialId: id, usageType: 'reference' },
      })
      return { articleId, materialId: id }
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'materials',
      action: 'cite_material',
      targetType: 'material',
      targetId: id,
      targetTitle: material.title,
      summary: `引用素材到工作台：${material.title}`,
      detail: { articleId: result.articleId },
    })
    return result
  }

  /** 按热点/原链接/标题查重（热点转素材用） */
  async findDuplicateByHotspot(hotspotId: string) {
    return this.prisma.material.findFirst({
      where: { hotspotId, status: { not: MaterialStatus.Archived } },
    })
  }

  private timeRangeStart(range: 'today' | '7d' | '30d'): Date {
    const now = new Date()
    const days = range === 'today' ? 1 : range === '7d' ? 7 : 30
    return new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
  }

  /** 输出视图：把 Prisma 记录中的 JSON 字段与计数整理为前端结构 */
  private toViewModel(record: Record<string, unknown> & { keywords?: unknown; _count?: { articles?: number } }, withArticles = false) {
    const { _count, keywords, articles, files, ...rest } = record as Record<string, unknown> & {
      _count?: { articles?: number }
      keywords?: string[] | string | null
      articles?: { article: { id: string; title: string | null } }[]
      files?: unknown[]
    }
    const view: Record<string, unknown> = {
      ...rest,
      keywords: Array.isArray(keywords) ? keywords : keywords ? [keywords] : [],
      mediaFiles: files ?? [],
      referencedCount: _count?.articles ?? 0,
    }
    if (withArticles && articles) {
      view.referencedArticles = articles.map((a) => a.article)
    }
    return view
  }
}
