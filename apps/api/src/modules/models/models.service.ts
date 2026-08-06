import { Injectable, NotFoundException } from '@nestjs/common'
import { CommonConfigStatus } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { CryptoService } from '../../security/crypto.service'
import type { PageResult } from '../../common/response'
import type { CreateModelDto } from './dto/create-model.dto'
import type { UpdateModelDto } from './dto/update-model.dto'
import type { ModelQueryDto } from './dto/model-query.dto'

/** 返回给前端的模型视图：隐藏明文 Key，仅暴露脱敏结果 */
function toViewModel(record: {
  apiKeyEncrypted: string
  [key: string]: unknown
}, crypto: CryptoService) {
  const { apiKeyEncrypted, ...rest } = record
  return { ...rest, apiKeyMasked: crypto.mask(apiKeyEncrypted) }
}

@Injectable()
export class ModelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  async create(dto: CreateModelDto) {
    const record = await this.prisma.modelConfig.create({
      data: {
        protocol: dto.protocol,
        name: dto.name,
        modelId: dto.modelId,
        baseUrl: dto.baseUrl,
        apiKeyEncrypted: this.crypto.encrypt(dto.apiKey),
        status: dto.status ?? CommonConfigStatus.Active,
        purpose: dto.purpose ?? null,
        description: dto.description ?? null,
      },
    })
    return toViewModel(record, this.crypto)
  }

  async findPage(query: ModelQueryDto): Promise<PageResult<unknown>> {
    const { page = 1, pageSize = 20, keyword, status, purpose } = query
    const where = {
      ...(keyword
        ? {
            OR: [
              { name: { contains: keyword } },
              { modelId: { contains: keyword } },
              { baseUrl: { contains: keyword } },
            ],
          }
        : {}),
      ...(status ? { status } : {}),
      ...(purpose ? { purpose } : {}),
    }
    const [items, total] = await Promise.all([
      this.prisma.modelConfig.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.modelConfig.count({ where }),
    ])
    return {
      items: items.map((i) => toViewModel(i, this.crypto)),
      total,
      page,
      pageSize,
    }
  }

  async findOne(id: string) {
    const record = await this.prisma.modelConfig.findUnique({ where: { id } })
    if (!record) throw new NotFoundException('模型配置不存在')
    return toViewModel(record, this.crypto)
  }

  async update(id: string, dto: UpdateModelDto) {
    await this.findOne(id)
    const { apiKey, ...rest } = dto
    // apiKey 为空 → data 不含 apiKeyEncrypted，Prisma 保留原密文
    const data = {
      ...rest,
      ...(apiKey ? { apiKeyEncrypted: this.crypto.encrypt(apiKey) } : {}),
    }
    const updated = await this.prisma.modelConfig.update({
      where: { id },
      data,
    })
    return toViewModel(updated, this.crypto)
  }

  async remove(id: string) {
    await this.findOne(id)
    return this.prisma.modelConfig.delete({ where: { id } })
  }

  async setStatus(id: string, status: CommonConfigStatus) {
    await this.findOne(id)
    const updated = await this.prisma.modelConfig.update({
      where: { id },
      data: { status },
    })
    return toViewModel(updated, this.crypto)
  }

  /** 测试模型连通性（MVP mock：根据存在性返回结果） */
  async testConnection(id: string) {
    await this.findOne(id)
    // 第三期接真实探测；当前返回模拟结果
    return { success: true, latencyMs: 120, modelId: id }
  }
}
