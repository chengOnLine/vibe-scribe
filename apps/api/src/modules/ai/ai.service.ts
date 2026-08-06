import { Injectable, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaService } from '../../prisma/prisma.service'
import { CryptoService } from '../../security/crypto.service'
import { isTestPlaceholderKey } from '../../security/key-utils'
import {
  GenerationAction,
  GenerationStatus,
  GenerationTargetType,
  ModelPurpose,
} from '@vibe-scribe/shared'

export interface GenerateArticleContext {
  articleId: string
  title?: string | null
  summary?: string | null
  tags?: string[]
  materialTitles: string
  strategyPrompt?: string | null
  stylePrompt?: string | null
  modelId?: string | null
  instruction?: string | null
}

export interface GenerateArticleResult {
  title: string
  body: string
  summary: string
  keywords: string[]
  modelConfigId: string | null
}

export interface RecommendOpportunitiesInput {
  strategy?: { id?: string; name?: string; angles?: string | null } | null
  hotspots: { id: string; title: string; heatScore?: number | null }[]
  limit?: number
}

export interface OpportunitySuggestion {
  hotspotId: string
  title: string
  angle: string
  reason: string
}

/**
 * AI 服务：统一模型调用入口，按用途路由模型。
 * - pickModel(purpose)：优先匹配用途模型或通用模型，其次任意启用模型
 * - 无可用模型或调用失败时降级为规则 mock，保证创作流程不中断
 * - 每次调用写入 GenerationTrace
 */
@Injectable()
export class AIService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly config: ConfigService,
  ) {}

  /** 按用途路由选择启用模型：purposes 包含目标用途或 general 优先，其次任意启用 */
  async pickModel(purpose: ModelPurpose) {
    return (
      (await this.prisma.modelConfig.findFirst({
        where: {
          status: 'active',
          OR: [
            { purposes: { array_contains: purpose } },
            { purposes: { array_contains: ModelPurpose.General } },
          ],
        },
      })) ??
      (await this.prisma.modelConfig.findFirst({
        where: { status: 'active' },
      }))
    )
  }

  /** 生成初稿：真实模型优先，失败降级 mock */
  async generateArticle(ctx: GenerateArticleContext): Promise<GenerateArticleResult> {
    const model = ctx.modelId
      ? await this.prisma.modelConfig.findUnique({ where: { id: ctx.modelId } })
      : await this.pickModel(ModelPurpose.GenerateDraft)

    if (model && this.isRealKey(model.apiKeyEncrypted)) {
      try {
        return await this.callModel(model, ctx)
      } catch {
        // 降级 mock，保留用户上下文
      }
    }
    return this.mockGenerate(ctx, model?.id ?? null)
  }

  /** 素材摘要：路由 summarize 用途模型，写回 aiSummary 并记录 trace */
  async summarizeMaterial(materialId: string) {
    const material = await this.prisma.material.findUnique({
      where: { id: materialId },
    })
    if (!material) throw new NotFoundException('素材不存在')
    const text = material.body ?? material.description ?? material.title ?? ''

    const model = await this.pickModel(ModelPurpose.Summarize)
    let summary: string
    let modelConfigId = model?.id ?? null
    if (model && this.isRealKey(model.apiKeyEncrypted)) {
      try {
        summary = await this.callModelText(
          model,
          `请为以下内容生成不超过 120 字的简洁摘要，突出核心信息：\n${text.slice(0, 4000)}`,
          300,
        )
      } catch {
        summary = this.mockSummary(text)
      }
    } else {
      summary = this.mockSummary(text)
    }

    const trace = await this.prisma.generationTrace.create({
      data: {
        targetType: GenerationTargetType.Material,
        targetId: materialId,
        action: GenerationAction.Summarize,
        modelConfigId,
        requestSnapshot: { textLength: text.length },
        responseSnapshot: { summaryLength: summary.length },
        status: GenerationStatus.Success,
      },
    })
    await this.prisma.material.update({
      where: { id: materialId },
      data: { aiSummary: summary },
    })
    return { summary, modelConfigId, traceId: trace.id }
  }

  /** 首页角度推荐：加载当前策略与热点后路由 recommend_opportunities 用途模型 */
  async recommendOpportunitiesForDashboard(dto: {
    strategyId?: string
    limit?: number
  }): Promise<OpportunitySuggestion[]> {
    const strategy = dto.strategyId
      ? await this.prisma.contentStrategy.findUnique({
          where: { id: dto.strategyId },
        })
      : await this.prisma.contentStrategy.findFirst({
          where: { isCurrent: true, status: 'active' },
        })
    const hotspots = await this.prisma.hotspot.findMany({
      where: { status: 'active' },
      orderBy: { heatScore: 'desc' },
      take: dto.limit ?? 10,
    })
    return this.recommendOpportunities({
      strategy: strategy
        ? { id: strategy.id, name: strategy.name, angles: strategy.angles }
        : null,
      hotspots: hotspots.map((h) => ({
        id: h.id,
        title: h.title,
        heatScore: h.heatScore,
      })),
      limit: dto.limit,
    })
  }

  /** 创作角度推荐：路由 recommend_opportunities 用途模型 */
  async recommendOpportunities(
    input: RecommendOpportunitiesInput,
  ): Promise<OpportunitySuggestion[]> {
    const limit = input.limit ?? 10
    const hotspots = input.hotspots.slice(0, limit)
    const model = await this.pickModel(ModelPurpose.RecommendOpportunities)
    const strategy = input.strategy

    if (model && this.isRealKey(model.apiKeyEncrypted)) {
      try {
        const prompt = [
          `请根据内容策略「${strategy?.name ?? '通用'}${
            strategy?.angles ? `（建议角度：${strategy.angles}）` : ''
          }」和以下热点，推荐 ${hotspots.length} 个可创作的选题角度。`,
          '每条输出一行，格式：标题 | 角度 | 推荐理由',
          `热点列表：\n${hotspots.map((h, i) => `${i + 1}. ${h.title}`).join('\n')}`,
        ].join('\n')
        const text = await this.callModelText(model, prompt, 800)
        return this.parseAngleLines(text, hotspots)
      } catch {
        // fall through to mock
      }
    }
    return this.mockOpportunities(hotspots, strategy)
  }

  /** 真实模型单文本调用，返回原始文本 */
  private async callModelText(
    model: {
      id: string
      protocol: string
      baseUrl: string
      modelId: string
      apiKeyEncrypted: string
    },
    prompt: string,
    maxTokens = 2000,
  ): Promise<string> {
    const apiKey = this.crypto.decrypt(model.apiKeyEncrypted)
    const url =
      model.protocol === 'anthropic'
        ? `${model.baseUrl}/messages`
        : `${model.baseUrl}/chat/completions`
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    const payload: Record<string, unknown> =
      model.protocol === 'anthropic'
        ? {
            model: model.modelId,
            max_tokens: maxTokens,
            messages: [{ role: 'user', content: prompt }],
          }
        : {
            model: model.modelId,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.7,
          }
    if (model.protocol === 'anthropic') {
      headers['x-api-key'] = apiKey
      headers['anthropic-version'] = '2023-06-01'
    } else {
      headers.Authorization = `Bearer ${apiKey}`
    }

    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    })
    if (!res.ok) throw new Error(`模型调用失败: ${res.status}`)
    const json = (await res.json()) as {
      content?: { text?: string }[]
      choices?: { message?: { content?: string } }[]
    }
    const text = (json.choices?.[0]?.message?.content ??
      json.content?.[0]?.text ??
      '') as string
    if (!text.trim()) throw new Error('模型返回为空')
    return text
  }

  /** 初稿：真实模型调用（复用 callModelText + 标题兜底） */
  private async callModel(
    model: { id: string; protocol: string; baseUrl: string; modelId: string; apiKeyEncrypted: string },
    ctx: GenerateArticleContext,
  ): Promise<GenerateArticleResult> {
    const body = await this.callModelText(model, this.buildPrompt(ctx), 2000)
    return {
      title: this.fallbackTitle(ctx),
      body,
      summary: ctx.summary ?? '',
      keywords: ctx.tags ?? [],
      modelConfigId: model.id,
    }
  }

  /** 标题兜底：空标题时用素材或默认文案 */
  private fallbackTitle(ctx: GenerateArticleContext): string {
    const t = ctx.title?.trim()
    if (t) return t
    if (ctx.materialTitles) return `${ctx.materialTitles}的创作灵感`
    return '新文章初稿'
  }

  /** 规则 mock 生成初稿 */
  private mockGenerate(
    ctx: GenerateArticleContext,
    modelConfigId: string | null,
  ): GenerateArticleResult {
    const title = this.fallbackTitle(ctx)
    const body = [
      `# ${title}`,
      '',
      `基于引用素材${ctx.materialTitles ? `（${ctx.materialTitles}）` : ''}生成的内容草稿。`,
      '',
      ctx.strategyPrompt ? `内容策略：${ctx.strategyPrompt}\n` : '',
      ctx.stylePrompt ? `风格要求：${ctx.stylePrompt}\n` : '',
      '这里是 AI 生成的正文。接入真实模型后，将根据素材、策略与风格生成完整正文。',
      ctx.instruction ? `\n用户补充要求：${ctx.instruction}` : '',
    ]
      .filter(Boolean)
      .join('\n')
    return {
      title,
      body,
      summary: ctx.summary ?? '',
      keywords: ctx.tags ?? [],
      modelConfigId,
    }
  }

  /** mock 摘要：截取正文前 120 字（诚实截断，非伪造） */
  private mockSummary(text: string): string {
    const plain = text.replace(/\s+/g, ' ').trim()
    if (!plain) return '暂无内容可摘要'
    return plain.length > 120 ? `${plain.slice(0, 120)}…` : plain
  }

  /** mock 角度推荐：策略角度 + 热点标题拼接 */
  private mockOpportunities(
    hotspots: { id: string; title: string; heatScore?: number | null }[],
    strategy?: { name?: string; angles?: string | null } | null,
  ): OpportunitySuggestion[] {
    const angleBase = strategy?.angles?.split(/[\s,，/、]/)[0] ?? '结合热点'
    return hotspots.map((h) => ({
      hotspotId: h.id,
      title: h.title,
      angle: `${angleBase}：${h.title}`,
      reason: h.heatScore != null ? `热点热度 ${h.heatScore}，可作选题参考` : '可作选题参考',
    }))
  }

  /** 解析真实模型返回的「标题 | 角度 | 理由」行 */
  private parseAngleLines(
    text: string,
    hotspots: { id: string; title: string }[],
  ): OpportunitySuggestion[] {
    return text
      .split('\n')
      .map((line) => line.split('|').map((s) => s.trim()))
      .filter((parts) => parts.length >= 2 && parts[0])
      .map((parts, i) => ({
        hotspotId: hotspots[i]?.id ?? '',
        title: parts[0],
        angle: parts[1] ?? parts[0],
        reason: parts[2] ?? 'AI 推荐',
      }))
      .filter((o) => o.hotspotId)
  }

  private buildPrompt(ctx: GenerateArticleContext): string {
    return [
      '请根据以下上下文生成一篇完整的文章初稿。',
      `标题建议：${ctx.title ?? '（待定）'}`,
      `引用素材：${ctx.materialTitles || '无'}`,
      ctx.strategyPrompt ? `内容策略要求：${ctx.strategyPrompt}` : '',
      ctx.stylePrompt ? `风格要求：${ctx.stylePrompt}` : '',
      ctx.instruction ? `用户补充要求：${ctx.instruction}` : '',
      '输出要求：返回完整正文，包含标题与小节。',
    ]
      .filter(Boolean)
      .join('\n')
  }

  /**
   * 判断是否配置了真实可用的 Key。
   * 种子/测试数据使用含 test 的占位 key，解密后含 test 视为非真实，避免用假 key 打外部模型 API。
   */
  private isRealKey(encrypted: string): boolean {
    try {
      return !isTestPlaceholderKey(this.crypto.decrypt(encrypted))
    } catch {
      return false
    }
  }
}
