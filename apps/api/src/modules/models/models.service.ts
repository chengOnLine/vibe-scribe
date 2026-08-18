import { Injectable, NotFoundException } from '@nestjs/common'
import {
  CommonConfigStatus,
  ModelPurpose,
  OperationActorType,
  OperationResult,
} from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'
import { CryptoService } from '../../security/crypto.service'
import { isTestPlaceholderKey } from '../../security/key-utils'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import type { PageResult } from '../../common/response'
import type { CreateModelDto } from './dto/create-model.dto'
import type { UpdateModelDto } from './dto/update-model.dto'
import type { ModelQueryDto } from './dto/model-query.dto'

/** 返回给前端的模型视图：隐藏明文 Key，仅暴露脱敏结果 */
function toViewModel<T extends { apiKeyEncrypted: string }>(
  record: T,
  crypto: CryptoService,
): Omit<T, 'apiKeyEncrypted'> & { apiKeyMasked: string } {
  const { apiKeyEncrypted, ...rest } = record
  return {
    ...rest,
    apiKeyMasked: crypto.mask(apiKeyEncrypted),
  } as Omit<T, 'apiKeyEncrypted'> & { apiKeyMasked: string }
}

@Injectable()
export class ModelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly operationLogs: OperationLogsService,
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
        maxTokens: dto.maxTokens ?? null,
      },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'models',
      action: 'create',
      targetType: 'model_config',
      targetId: record.id,
      targetTitle: record.name,
      summary: `创建模型配置：${record.name}`,
      detail: {
        protocol: record.protocol,
        modelId: record.modelId,
        baseUrl: record.baseUrl,
        purposes: record.purposes,
        status: record.status,
        maxTokens: record.maxTokens,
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
    const existing = await this.findOne(id)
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
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'models',
      action: 'update',
      targetType: 'model_config',
      targetId: id,
      targetTitle: existing.name,
      summary: `更新模型配置：${existing.name}`,
      detail: {
        modelId: updated.modelId,
        baseUrl: updated.baseUrl,
        status: updated.status,
        ...(dto.maxTokens !== undefined ? { maxTokens: updated.maxTokens } : {}),
        ...(dto.apiKey ? { keyChanged: true } : {}),
      },
    })
    return toViewModel(updated, this.crypto)
  }

  async remove(id: string) {
    const existing = await this.findOne(id)
    const deleted = await this.prisma.modelConfig.delete({ where: { id } })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'models',
      action: 'delete',
      targetType: 'model_config',
      targetId: id,
      targetTitle: existing.name,
      summary: `删除模型配置：${existing.name}`,
    })
    return deleted
  }

  async setStatus(id: string, status: CommonConfigStatus) {
    const existing = await this.findOne(id)
    const updated = await this.prisma.modelConfig.update({
      where: { id },
      data: { status },
    })
    const isActive = status === CommonConfigStatus.Active
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'models',
      action: isActive ? 'enable' : 'disable',
      targetType: 'model_config',
      targetId: id,
      targetTitle: existing.name,
      summary: `${isActive ? '启用' : '停用'}模型配置：${existing.name}`,
    })
    return toViewModel(updated, this.crypto)
  }

  /**
   * 测试模型连通性（真实探测）并记录操作日志（失败时附错误信息）：
   * - 测试占位 key：诚实返回失败并提示无法验证
   * - 真实 key：先 GET /models，JSON 响应则校验 modelId 在列表中
   * - /models 不可用（非 JSON）时：发送最小 chat 请求探活并验证 modelId
   */
  async testConnection(id: string) {
    const record = await this.prisma.modelConfig.findUnique({ where: { id } })
    if (!record) throw new NotFoundException('模型配置不存在')
    const result = await this.runConnectionTest(record)
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'models',
      action: 'test_model_connection',
      targetType: 'model_config',
      targetId: id,
      targetTitle: record.name,
      summary: `测试模型连接：${record.name}`,
      result: result.success ? OperationResult.Success : OperationResult.Failed,
      detail: { latencyMs: result.latencyMs, message: result.message },
      ...(result.success ? {} : { errorCode: 'CONNECTION_FAILED', errorMessage: result.message }),
    })
    return result
  }

  /**
   * 实际连通性探测（不含日志）。提取自 testConnection：解密失败 / 测试占位 key 提前返回，
   * 其余路径逐步从 GET /models 回退到 chat probe。每次调用恰好触发一次探测。
   */
  private async runConnectionTest(record: {
    id: string
    apiKeyEncrypted: string
    baseUrl: string
    protocol: string
    modelId: string
  }): Promise<{ success: boolean; latencyMs: number; modelId: string; message: string }> {
    let apiKey: string
    try {
      apiKey = this.crypto.decrypt(record.apiKeyEncrypted)
    } catch {
      return { success: false, latencyMs: 0, modelId: record.id, message: 'API Key 解密失败，请重新保存' }
    }

    if (isTestPlaceholderKey(apiKey)) {
      return {
        success: false,
        latencyMs: 0,
        modelId: record.id,
        message: '当前为测试占位 Key，无法验证真实连通性。请填写真实 API Key 后再测试',
      }
    }

    const baseUrl = record.baseUrl.replace(/\/$/, '')
    const isAnthropic = record.protocol === 'anthropic'

    // Step 1：GET /models 尝试从模型列表校验 modelId
    const modelsUrl = `${baseUrl}/models`
    const modelsHeaders: Record<string, string> = { 'Content-Type': 'application/json' }
    if (isAnthropic) {
      modelsHeaders['x-api-key'] = apiKey
      modelsHeaders['anthropic-version'] = '2023-06-01'
    } else {
      modelsHeaders.Authorization = `Bearer ${apiKey}`
    }

    const started = Date.now()
    try {
      const modelsRes = await fetch(modelsUrl, {
        method: 'GET',
        headers: modelsHeaders,
        signal: AbortSignal.timeout(10000),
      })
      const latencyMs = Date.now() - started

      if (modelsRes.ok) {
        const contentType = modelsRes.headers.get('content-type') ?? ''
        if (contentType.includes('application/json')) {
          const body = await modelsRes.json()
          const models: Array<{ id: string }> = body?.data ?? []
          if (models.length > 0) {
            const found = models.some((m) => m.id === record.modelId)
            if (!found) {
              const available = models
                .slice(0, 10)
                .map((m) => m.id)
                .join(', ')
              return {
                success: false,
                latencyMs,
                modelId: record.id,
                message: `模型 ID "${record.modelId}" 不在可用列表中（前 10 个可用：${available || '无'}）。请检查 modelId 是否填写正确`,
              }
            }
            // modelId 在列表中，验证通过
            return { success: true, latencyMs, modelId: record.id, message: '连接成功' }
          }
          // JSON 响应但 data 为空，回退到 chat probe
        }
        // 非 JSON 或空 data → 回退到 chat probe
      }
      // HTTP 非 200 也回退到 chat probe（/models 端点可能不存在）
    } catch {
      // /models 请求异常，回退到 chat probe
    }

    // Step 2：/models 不可用，发送最小 chat 请求验证 modelId
    return this.probeWithChat(record.id, record.modelId, baseUrl, apiKey, isAnthropic)
  }

  /**
   * 发送一条 max_tokens=1 的 chat 请求探活，验证 modelId 是否真实存在。
   * 检查响应是否为合法 JSON API 响应，防止将 HTML 页面误判为成功。
   */
  private async probeWithChat(
    id: string,
    modelId: string,
    baseUrl: string,
    apiKey: string,
    isAnthropic: boolean,
  ) {
    const started = Date.now()
    try {
      let chatUrl: string
      let body: string
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }

      if (isAnthropic) {
        chatUrl = `${baseUrl}/messages`
        headers['x-api-key'] = apiKey
        headers['anthropic-version'] = '2023-06-01'
        body = JSON.stringify({
          model: modelId,
          max_tokens: 1,
          messages: [{ role: 'user', content: 'hi' }],
        })
      } else {
        chatUrl = `${baseUrl}/chat/completions`
        headers.Authorization = `Bearer ${apiKey}`
        body = JSON.stringify({
          model: modelId,
          max_tokens: 1,
          messages: [{ role: 'user', content: 'hi' }],
        })
      }

      const res = await fetch(chatUrl, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(15000),
      })
      const latencyMs = Date.now() - started
      const responseText = await res.text()
      const isJsonResponse = (res.headers.get('content-type') ?? '').includes('application/json')

      // 响应不是 JSON（HTML 页面等）→ 说明端点不对或代理配置有问题
      if (!isJsonResponse) {
        return {
          success: false,
          latencyMs,
          modelId: id,
          message: `API 返回了非 JSON 响应（可能是 HTML 页面）。请检查 baseUrl 和协议（protocol）是否配置正确`,
        }
      }

      // HTTP 200 + JSON：验证是否为有效的 chat 响应
      if (res.ok) {
        let json: unknown
        try {
          json = JSON.parse(responseText)
        } catch {
          return {
            success: false,
            latencyMs,
            modelId: id,
            message: 'API 返回了无效的 JSON 格式',
          }
        }
        const isValid = isAnthropic
          ? (json as any)?.type === 'message' || (json as any)?.content !== undefined
          : (json as any)?.choices !== undefined || (json as any)?.object === 'chat.completion'
        if (isValid) {
          return { success: true, latencyMs, modelId: id, message: '连接成功' }
        }
        return {
          success: false,
          latencyMs,
          modelId: id,
          message: `API 返回了意外的 JSON（非标准 chat 响应）：${responseText.slice(0, 200)}`,
        }
      }

      // HTTP 非 200 + JSON：根据错误内容判断
      const lower = responseText.toLowerCase()

      // 认证/鉴权失败
      if (res.status === 401 || res.status === 403) {
        return {
          success: false,
          latencyMs,
          modelId: id,
          message: `认证失败 HTTP ${res.status}：${responseText.slice(0, 120)}`,
        }
      }

      // 模型不存在（英文 + 中文 + 常见错误码）
      if (
        lower.includes('model not found') ||
        lower.includes('does not exist') ||
        lower.includes('unknown model') ||
        lower.includes('no such model') ||
        lower.includes('model_not_found') ||
        lower.includes('not_found_error') ||
        lower.includes('invalid_model') ||
        lower.includes('模型不存在') ||
        lower.includes('找不到') && lower.includes('模型') ||
        lower.includes('model') && lower.includes('不存在')
      ) {
        return {
          success: false,
          latencyMs,
          modelId: id,
          message: `模型 ID "${modelId}" 不存在或无权访问。请检查 modelId 是否填写正确`,
        }
      }

      // 速率限制 / 配额不足 → modelId 本身有效，视为连通
      if (
        res.status === 429 ||
        lower.includes('rate limit') ||
        lower.includes('rate_limit') ||
        lower.includes('too many requests') ||
        lower.includes('quota') ||
        lower.includes('insufficient') ||
        lower.includes('billing')
      ) {
        return {
          success: true,
          latencyMs,
          modelId: id,
          message: `连接成功（API 返回 HTTP ${res.status}：${responseText.slice(0, 120)}）`,
        }
      }

      // 400/404 但未匹配到已知安全模式 → 保守处理为失败（大概率是模型不存在）
      if (res.status === 400 || res.status === 404) {
        return {
          success: false,
          latencyMs,
          modelId: id,
          message: `模型测试失败 HTTP ${res.status}：${responseText.slice(0, 200)}`,
        }
      }

      // 其他 5xx 等 → 服务端问题，视为连通
      return {
        success: true,
        latencyMs,
        modelId: id,
        message: `连接成功（API 返回 HTTP ${res.status}：${responseText.slice(0, 120)}）`,
      }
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
