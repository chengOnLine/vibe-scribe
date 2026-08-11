import { Injectable, NotFoundException } from '@nestjs/common'
import { CommonConfigStatus, OperationActorType } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import type { PageResult } from '../../common/response'
import type { CreateSourceDto } from './dto/create-source.dto'
import type { UpdateSourceDto } from './dto/update-source.dto'
import type { SourceQueryDto } from './dto/source-query.dto'

@Injectable()
export class SourcesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly operationLogs: OperationLogsService,
  ) {}

  async create(dto: CreateSourceDto) {
    const source = await this.prisma.sourceConfig.create({
      data: {
        name: dto.name,
        status: dto.status,
        type: dto.type,
        url: dto.url ?? null,
        reliability: dto.reliability ?? null,
        description: dto.description ?? null,
      },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'sources',
      action: 'create',
      targetType: 'source',
      targetId: source.id,
      targetTitle: source.name,
      summary: `创建信源：${source.name}`,
    })
    return source
  }

  async findPage(query: SourceQueryDto): Promise<PageResult<unknown>> {
    const { page = 1, pageSize = 20, keyword, status, type } = query
    const where = {
      ...(keyword
        ? {
            OR: [
              { name: { contains: keyword } },
              { description: { contains: keyword } },
              { url: { contains: keyword } },
            ],
          }
        : {}),
      ...(status ? { status } : {}),
      ...(type ? { type } : {}),
    }
    const [items, total] = await Promise.all([
      this.prisma.sourceConfig.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.sourceConfig.count({ where }),
    ])
    return { items, total, page, pageSize }
  }

  async findOne(id: string) {
    const record = await this.prisma.sourceConfig.findUnique({ where: { id } })
    if (!record) throw new NotFoundException('信源不存在')
    return record
  }

  async update(id: string, dto: UpdateSourceDto) {
    const existing = await this.findOne(id)
    const updated = await this.prisma.sourceConfig.update({
      where: { id },
      data: dto,
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'sources',
      action: 'update',
      targetType: 'source',
      targetId: id,
      targetTitle: existing.name,
      summary: `更新信源：${existing.name}`,
    })
    return updated
  }

  async remove(id: string) {
    const source = await this.findOne(id)
    const deleted = await this.prisma.sourceConfig.delete({ where: { id } })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'sources',
      action: 'delete',
      targetType: 'source',
      targetId: id,
      targetTitle: source.name,
      summary: `删除信源：${source.name}`,
    })
    return deleted
  }

  async setStatus(id: string, status: CommonConfigStatus) {
    const source = await this.findOne(id)
    const updated = await this.prisma.sourceConfig.update({
      where: { id },
      data: { status },
    })
    const isActive = status === CommonConfigStatus.Active
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'sources',
      action: isActive ? 'enable' : 'disable',
      targetType: 'source',
      targetId: id,
      targetTitle: source.name,
      summary: `${isActive ? '启用' : '停用'}信源：${source.name}`,
    })
    return updated
  }
}
