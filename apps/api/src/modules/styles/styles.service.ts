import { Injectable, NotFoundException } from '@nestjs/common'
import { StyleStatus } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import type { PageResult } from '../../common/response'
import type { CreateStyleDto } from './dto/create-style.dto'
import type { UpdateStyleDto } from './dto/update-style.dto'
import type { StyleQueryDto } from './dto/style-query.dto'

@Injectable()
export class StylesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateStyleDto) {
    return this.prisma.styleProfile.create({
      data: {
        name: dto.name,
        description: dto.description ?? null,
        prompt: dto.prompt,
        status: dto.status ?? StyleStatus.Draft,
        applicablePlatforms: dto.applicablePlatforms ?? [],
      },
    })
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
    await this.findOne(id)
    const { applicablePlatforms, ...rest } = dto
    return this.prisma.styleProfile.update({
      where: { id },
      data: {
        ...rest,
        ...(applicablePlatforms !== undefined ? { applicablePlatforms } : {}),
      },
    })
  }

  async remove(id: string) {
    await this.findOne(id)
    return this.prisma.styleProfile.delete({ where: { id } })
  }

  async setStatus(id: string, status: StyleStatus) {
    await this.findOne(id)
    return this.prisma.styleProfile.update({ where: { id }, data: { status } })
  }
}
