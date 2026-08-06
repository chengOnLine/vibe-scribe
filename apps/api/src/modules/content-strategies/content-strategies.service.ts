import { Injectable, NotFoundException } from '@nestjs/common'
import { CommonConfigStatus } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import type { PageResult } from '../../common/response'
import type { CreateStrategyDto } from './dto/create-strategy.dto'
import type { UpdateStrategyDto } from './dto/update-strategy.dto'
import type { StrategyQueryDto } from './dto/strategy-query.dto'

@Injectable()
export class ContentStrategiesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateStrategyDto) {
    return this.prisma.contentStrategy.create({
      data: {
        name: dto.name,
        industry: dto.industry ?? '通用',
        description: dto.description ?? null,
        audience: dto.audience,
        businessGoal: dto.businessGoal ?? null,
        painPoints: dto.painPoints ?? null,
        angles: dto.angles ?? null,
        tone: dto.tone ?? null,
        status: dto.status ?? CommonConfigStatus.Active,
      },
    })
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
    return { items, total, page, pageSize }
  }

  async findOne(id: string) {
    const record = await this.prisma.contentStrategy.findUnique({ where: { id } })
    if (!record) throw new NotFoundException('内容策略不存在')
    return record
  }

  async update(id: string, dto: UpdateStrategyDto) {
    await this.findOne(id)
    return this.prisma.contentStrategy.update({ where: { id }, data: dto })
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
    return this.prisma.contentStrategy.findFirst({
      where: { isCurrent: true, status: CommonConfigStatus.Active },
    })
  }
}
