import { Injectable, NotFoundException } from '@nestjs/common'
import { OperationActorType, StyleStatus } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import type { PageResult } from '../../common/response'
import type { CreateStyleDto } from './dto/create-style.dto'
import type { UpdateStyleDto } from './dto/update-style.dto'
import type { StyleQueryDto } from './dto/style-query.dto'

@Injectable()
export class StylesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly operationLogs: OperationLogsService,
  ) {}

  async create(dto: CreateStyleDto) {
    const style = await this.prisma.styleProfile.create({
      data: {
        name: dto.name,
        description: dto.description ?? null,
        prompt: dto.prompt,
        status: dto.status ?? StyleStatus.Draft,
        applicablePlatforms: dto.applicablePlatforms ?? [],
      },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'styles',
      action: 'create',
      targetType: 'style',
      targetId: style.id,
      targetTitle: style.name,
      summary: `创建风格：${style.name}`,
    })
    return style
  }

  async findPage(query: StyleQueryDto): Promise<PageResult<unknown>> {
    const { page = 1, pageSize = 20, keyword, status } = query
    const where = {
      ...(keyword
        ? {
            OR: [
              { name: { contains: keyword } },
              { description: { contains: keyword } },
              { prompt: { contains: keyword } },
            ],
          }
        : {}),
      ...(status ? { status } : {}),
    }
    const [items, total] = await Promise.all([
      this.prisma.styleProfile.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.styleProfile.count({ where }),
    ])
    return { items, total, page, pageSize }
  }

  async findOne(id: string) {
    const record = await this.prisma.styleProfile.findUnique({ where: { id } })
    if (!record) throw new NotFoundException('风格不存在')
    return record
  }

  async update(id: string, dto: UpdateStyleDto) {
    const existing = await this.findOne(id)
    const { applicablePlatforms, ...rest } = dto
    const updated = await this.prisma.styleProfile.update({
      where: { id },
      data: {
        ...rest,
        ...(applicablePlatforms !== undefined ? { applicablePlatforms } : {}),
      },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'styles',
      action: 'update',
      targetType: 'style',
      targetId: id,
      targetTitle: existing.name,
      summary: `更新风格：${existing.name}`,
    })
    return updated
  }

  async remove(id: string) {
    const style = await this.findOne(id)
    const deleted = await this.prisma.styleProfile.delete({ where: { id } })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'styles',
      action: 'delete',
      targetType: 'style',
      targetId: id,
      targetTitle: style.name,
      summary: `删除风格：${style.name}`,
    })
    return deleted
  }

  async setStatus(id: string, status: StyleStatus) {
    const style = await this.findOne(id)
    const updated = await this.prisma.styleProfile.update({
      where: { id },
      data: { status },
    })
    const action =
      status === StyleStatus.Active
        ? 'enable'
        : status === StyleStatus.Draft
          ? 'disable'
          : 'archive'
    const label =
      status === StyleStatus.Active
        ? '启用'
        : status === StyleStatus.Draft
          ? '停用'
          : '归档'
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'styles',
      action,
      targetType: 'style',
      targetId: id,
      targetTitle: style.name,
      summary: `${label}风格：${style.name}`,
    })
    return updated
  }
}
