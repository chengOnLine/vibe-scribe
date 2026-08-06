import { Injectable, NotFoundException } from '@nestjs/common'
import { CommonConfigStatus } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import type { PageResult } from '../../common/response'
import type { CreateSourceDto } from './dto/create-source.dto'
import type { UpdateSourceDto } from './dto/update-source.dto'
import type { SourceQueryDto } from './dto/source-query.dto'

@Injectable()
export class SourcesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateSourceDto) {
    return this.prisma.sourceConfig.create({
      data: {
        name: dto.name,
        status: dto.status,
        type: dto.type,
        url: dto.url ?? null,
        reliability: dto.reliability ?? null,
        description: dto.description ?? null,
      },
    })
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
    await this.findOne(id)
    return this.prisma.sourceConfig.update({ where: { id }, data: dto })
  }

  async remove(id: string) {
    await this.findOne(id)
    return this.prisma.sourceConfig.delete({ where: { id } })
  }

  async setStatus(id: string, status: CommonConfigStatus) {
    await this.findOne(id)
    return this.prisma.sourceConfig.update({ where: { id }, data: { status } })
  }
}
