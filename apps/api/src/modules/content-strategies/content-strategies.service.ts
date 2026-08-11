import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  CommonConfigStatus,
  PublishingPlatform,
  StyleStatus,
} from '@vibe-scribe/shared'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import type { PageResult } from '../../common/response'
import type { CreateStrategyDto } from './dto/create-strategy.dto'
import type { PlatformStyleDto } from './dto/platform-style.dto'
import type { StrategyQueryDto } from './dto/strategy-query.dto'
import type { UpdateStrategyDto } from './dto/update-strategy.dto'

const strategyInclude = {
  platformStyles: { include: { style: true } },
} satisfies Prisma.ContentStrategyInclude

const DEFAULT_RELEVANCE_MODE = 'standard'
const RELEVANCE_MODES = new Set(['loose', 'standard', 'strict'])

type StrategyWithPlatformStyles = Prisma.ContentStrategyGetPayload<{
  include: typeof strategyInclude
}>

@Injectable()
export class ContentStrategiesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateStrategyDto) {
    const { platformStyles = [], ...strategyData } = dto
    const recommendationBoundary = this.normalizeRecommendationBoundary(strategyData)
    const created = await this.prisma.$transaction(async (tx) => {
      const strategy = await tx.contentStrategy.create({
        data: {
          name: strategyData.name,
          industry: strategyData.industry ?? '通用',
          description: strategyData.description ?? null,
          audience: strategyData.audience,
          businessGoal: strategyData.businessGoal ?? null,
          painPoints: strategyData.painPoints ?? null,
          angles: strategyData.angles ?? null,
          tone: strategyData.tone ?? null,
          ...recommendationBoundary,
          status: strategyData.status ?? CommonConfigStatus.Active,
        },
      })
      await this.replacePlatformStyles(tx, strategy.id, platformStyles)
      return tx.contentStrategy.findUnique({
        where: { id: strategy.id },
        include: strategyInclude,
      })
    })
    return this.mapStrategy(created)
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
        include: strategyInclude,
      }),
      this.prisma.contentStrategy.count({ where }),
    ])
    return { items: items.map((item) => this.mapStrategy(item)), total, page, pageSize }
  }

  async findOne(id: string) {
    const record = await this.prisma.contentStrategy.findUnique({
      where: { id },
      include: strategyInclude,
    })
    if (!record) throw new NotFoundException('内容策略不存在')
    return this.mapStrategy(record)
  }

  async update(id: string, dto: UpdateStrategyDto) {
    await this.findOne(id)
    const { platformStyles, ...rest } = dto
    const data = {
      ...rest,
      ...this.normalizeRecommendationBoundary(rest),
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.contentStrategy.update({ where: { id }, data })
      if (platformStyles !== undefined) {
        await this.replacePlatformStyles(tx, id, platformStyles)
      }
      return tx.contentStrategy.findUnique({
        where: { id },
        include: strategyInclude,
      })
    })
    return this.mapStrategy(updated)
  }

  async remove(id: string) {
    await this.findOne(id)
    return this.prisma.contentStrategy.delete({ where: { id } })
  }

  async setStatus(id: string, status: CommonConfigStatus) {
    await this.findOne(id)
    return this.prisma.contentStrategy.update({ where: { id }, data: { status } })
  }

  /** 设为当前策略：先取消其他策略的 isCurrent，再设置本条 */
  async setCurrent(id: string) {
    await this.findOne(id)
    return this.prisma.$transaction(async (tx) => {
      await tx.contentStrategy.updateMany({
        where: { id: { not: id } },
        data: { isCurrent: false },
      })
      return tx.contentStrategy.update({
        where: { id },
        data: { isCurrent: true },
      })
    })
  }

  /** 读取当前启用且 isCurrent 的策略（首页推荐用） */
  async findCurrent() {
    const record = await this.prisma.contentStrategy.findFirst({
      where: { isCurrent: true, status: CommonConfigStatus.Active },
      include: strategyInclude,
    })
    return record ? this.mapStrategy(record) : null
  }

  private async replacePlatformStyles(
    tx: Prisma.TransactionClient,
    strategyId: string,
    bindings: PlatformStyleDto[],
  ) {
    if (!bindings.length) {
      await tx.strategyPlatformStyle.deleteMany({ where: { strategyId } })
      return
    }

    const styleIds = [...new Set(bindings.map((item) => item.styleId))]
    const activeStyles = await tx.styleProfile.findMany({
      where: { id: { in: styleIds }, status: StyleStatus.Active },
    })
    if (activeStyles.length !== styleIds.length) {
      throw new BadRequestException('平台写作风格必须存在且已启用')
    }
    for (const binding of bindings) {
      const style = activeStyles.find((item) => item.id === binding.styleId)
      const platforms = Array.isArray(style?.applicablePlatforms)
        ? (style.applicablePlatforms as string[])
        : []
      if (platforms.length && !platforms.includes(binding.platform)) {
        throw new BadRequestException('写作风格不适用于所选平台')
      }
    }
    await tx.strategyPlatformStyle.deleteMany({ where: { strategyId } })
    await tx.strategyPlatformStyle.createMany({
      data: bindings.map((item) => ({
        strategyId,
        platform: item.platform as PublishingPlatform,
        styleId: item.styleId,
      })),
    })
  }

  private mapStrategy(record: StrategyWithPlatformStyles | null) {
    if (!record) throw new NotFoundException('内容策略不存在')
    return {
      ...record,
      platformStyles: record.platformStyles.map((item) => ({
        platform: item.platform,
        styleId: item.styleId,
        styleName: item.style.name,
      })),
    }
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
