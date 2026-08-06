import { Injectable, NotFoundException } from '@nestjs/common'
import { CommonConfigStatus, ModelPurpose } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { CryptoService } from '../../security/crypto.service'
import { isTestPlaceholderKey } from '../../security/key-utils'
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
        purposes: dto.purposes ?? [ModelPurpose.General],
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

  /**
   * 测试模型连通性（真实探测）：
   * - 测试占位 key：诚实返回失败并提示无法验证
   * - 真实 key：实际请求模型 API（openai: GET /models；anthropic: GET /models），报告真实延迟
   */
  async testConnection(id: string) {
    const record = await this.prisma.modelConfig.findUnique({ where: { id } })
    if (!record) throw new NotFoundException('模型配置不存在')

    let apiKey: string
    try {
      apiKey = this.crypto.decrypt(record.apiKeyEncrypted)
    } catch {
      return { success: false, latencyMs: 0, modelId: id, message: 'API Key 解密失败，请重新保存' }
    }

    if (isTestPlaceholderKey(apiKey)) {
      return {
        success: false,
        latencyMs: 0,
        modelId: id,
        message: '当前为测试占位 Key，无法验证真实连通性。请填写真实 API Key 后再测试',
      }
    }

    const url =
      record.protocol === 'anthropic'
        ? `${record.baseUrl.replace(/\/$/, '')}/models`
        : `${record.baseUrl.replace(/\/$/, '')}/models`
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }
    if (record.protocol === 'anthropic') {
      headers['x-api-key'] = apiKey
      headers['anthropic-version'] = '2023-06-01'
    } else {
      headers.Authorization = `Bearer ${apiKey}`
    }

    const started = Date.now()
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(10000),
      })
      const latencyMs = Date.now() - started
      if (!res.ok) {
        return {
          success: false,
          latencyMs,
          modelId: id,
          message: `连接失败 HTTP ${res.status}：${(await res.text()).slice(0, 120)}`,
        }
      }
      return { success: true, latencyMs, modelId: id, message: '连接成功' }
    } catch (e) {
      return {
        success: false,
        latencyMs: Date.now() - started,
        modelId: id,
        message: e instanceof Error ? e.message : '连接失败',
      }
    }
  }
}
