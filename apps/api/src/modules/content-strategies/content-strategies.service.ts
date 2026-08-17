import { Injectable, NotFoundException } from '@nestjs/common'
import { CommonConfigStatus, OperationActorType } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import type { PageResult } from '../../common/response'
import type { CreateStrategyDto } from './dto/create-strategy.dto'
import type { StrategyQueryDto } from './dto/strategy-query.dto'
import type { UpdateStrategyDto } from './dto/update-strategy.dto'

const DEFAULT_RELEVANCE_MODE = 'standard'
const RELEVANCE_MODES = new Set(['loose', 'standard', 'strict'])

@Injectable()
export class ContentStrategiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly operationLogs: OperationLogsService,
  ) {}

  async create(dto: CreateStrategyDto) {
    const created = await this.prisma.contentStrategy.create({
      data: {
        name: dto.name,
        industry: dto.industry ?? '通用',
        description: dto.description ?? null,
        audience: dto.audience,
        businessGoal: dto.businessGoal ?? null,
        painPoints: dto.painPoints ?? null,
        angles: dto.angles ?? null,
        tone: dto.tone ?? null,
        ...this.normalizeRecommendationBoundary(dto),
        status: dto.status ?? CommonConfigStatus.Active,
      },
    })
    const view = this.mapStrategy(created)
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'content_strategies',
      action: 'create',
      targetType: 'content_strategy',
      targetId: view.id,
      targetTitle: view.name,
      summary: `创建内容策略：${view.name}`,
    })
    return view
  }

  async findPage(query: StrategyQueryDto): Promise<PageResult<unknown>> {
    const { page = 1, pageSize = 20, keyword, status } = query
    const where = {
      ...(keyword
        ? {
            OR: [
              { name: { contains: keyword } },
              { description: { contains: keyword } },
              { industry: { contains: keyword } },
            ],
          }
        : {}),
      ...(status ? { status } : {}),
    }
    const [items, total] = await Promise.all([
      this.prisma.contentStrategy.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.contentStrategy.count({ where }),
    ])
    return { items: items.map((item) => this.mapStrategy(item)), total, page, pageSize }
  }

  async findOne(id: string) {
    const record = await this.prisma.contentStrategy.findUnique({ where: { id } })
    if (!record) throw new NotFoundException('内容策略不存在')
    return this.mapStrategy(record)
  }

  async update(id: string, dto: UpdateStrategyDto) {
    await this.findOne(id)
    const data = {
      ...dto,
      ...this.normalizeRecommendationBoundary(dto),
    }
    const updated = await this.prisma.contentStrategy.update({ where: { id }, data })
    const view = this.mapStrategy(updated)
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'content_strategies',
      action: 'update',
      targetType: 'content_strategy',
      targetId: id,
      targetTitle: view.name,
      summary: `更新内容策略：${view.name}`,
    })
    return view
  }

  async remove(id: string) {
    const strategy = await this.findOne(id)
    const deleted = await this.prisma.contentStrategy.delete({ where: { id } })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'content_strategies',
      action: 'delete',
      targetType: 'content_strategy',
      targetId: id,
      targetTitle: strategy.name,
      summary: `删除内容策略：${strategy.name}`,
    })
    return deleted
  }

  async setStatus(id: string, status: CommonConfigStatus) {
    const strategy = await this.findOne(id)
    const updated = await this.prisma.contentStrategy.update({
      where: { id },
      data: { status },
    })
    const isActive = status === CommonConfigStatus.Active
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'content_strategies',
      action: isActive ? 'enable' : 'disable',
      targetType: 'content_strategy',
      targetId: id,
      targetTitle: strategy.name,
      summary: `${isActive ? '启用' : '停用'}内容策略：${strategy.name}`,
    })
    return updated
  }

  /** 设为当前策略：先取消其他策略的 isCurrent，再设置本条 */
  async setCurrent(id: string) {
    const strategy = await this.findOne(id)
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.contentStrategy.updateMany({
        where: { id: { not: id } },
        data: { isCurrent: false },
      })
      return tx.contentStrategy.update({
        where: { id },
        data: { isCurrent: true },
      })
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'content_strategies',
      action: 'set_current_strategy',
      targetType: 'content_strategy',
      targetId: id,
      targetTitle: strategy.name,
      summary: `设为当前策略：${strategy.name}`,
    })
    return updated
  }

  /** 读取当前启用且 isCurrent 的策略（首页推荐用） */
  async findCurrent() {
    const record = await this.prisma.contentStrategy.findFirst({
      where: { isCurrent: true, status: CommonConfigStatus.Active },
    })
    return record ? this.mapStrategy(record) : null
  }

  private mapStrategy<T extends { id: string; name: string }>(record: T | null): T {
    if (!record) throw new NotFoundException('内容策略不存在')
    return record
  }

  private normalizeRecommendationBoundary(input: {
    includeKeywords?: string[]
    excludeKeywords?: string[]
    relevanceMode?: string
  }) {
    const data: {
      includeKeywords?: string[]
      excludeKeywords?: string[]
      relevanceMode?: string
    } = {}
    if (input.includeKeywords !== undefined) {
      data.includeKeywords = this.normalizeKeywords(input.includeKeywords)
    }
    if (input.excludeKeywords !== undefined) {
      data.excludeKeywords = this.normalizeKeywords(input.excludeKeywords)
    }
    if (input.relevanceMode !== undefined) {
      data.relevanceMode = RELEVANCE_MODES.has(input.relevanceMode)
        ? input.relevanceMode
        : DEFAULT_RELEVANCE_MODE
    }
    return data
  }

  private normalizeKeywords(keywords: string[]) {
    return [
      ...new Set(
        keywords
          .map((keyword) => keyword.trim())
          .filter((keyword) => keyword.length > 0),
      ),
    ]
  }
}
