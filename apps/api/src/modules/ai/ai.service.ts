import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaService } from '../../prisma/prisma.service'
import { CryptoService } from '../../security/crypto.service'
import { isTestPlaceholderKey } from '../../security/key-utils'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import {
  GenerationAction,
  GenerationStatus,
  GenerationTargetType,
  ModelProtocol,
  ModelPurpose,
  OperationActorType,
  OperationResult,
} from '@vibe-scribe/shared'

export interface GenerateArticleContext {
  articleId: string
  title?: string | null
  summary?: string | null
  tags?: string[]
  materialTitles: string
  materialContext?: string | null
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
  /** 是否降级为规则 mock（无可用模型或全部候选模型调用失败） */
  degraded: boolean
}

export interface RewriteArticleInput {
  articleId: string
  markdown: string
  instruction: string
  modelId?: string | null
  materials: {
    title: string
    summary?: string | null
    excerpt?: string | null
    sourceUrl?: string | null
  }[]
  style?: { id: string; name: string; prompt: string } | null
}

export interface RewriteArticleResult {
  markdown: string
  modelConfigId: string
}

export interface RecommendOpportunitiesInput {
  strategy?: {
    id?: string
    name?: string
    industry?: string | null
    description?: string | null
    audience?: string | null
    businessGoal?: string | null
    painPoints?: string | null
    angles?: string | null
    tone?: string | null
    includeKeywords?: unknown
    excludeKeywords?: unknown
    relevanceMode?: string | null
  } | null
  hotspots: {
    id: string
    title: string
    keyword?: string | null
    keywords?: unknown
    summary?: string | null
    sourceText?: string | null
    heatScore?: number | null
    collectedAt?: string | null
  }[]
  limit?: number
}

const RECOMMENDATION_HOTSPOT_INPUT_LIMIT = 50
const HOTSPOT_SUMMARY_LIMIT = 1000

export interface StructuredOpportunityHotspot {
  hotspotId: string
  role: 'primary' | 'context' | 'evidence'
  relevanceScore: number
}

export interface StructuredOpportunitySuggestion {
  title: string
  angle: string
  reason: string
  score: number
  hotspots: StructuredOpportunityHotspot[]
}

export interface StructuredOpportunityResult {
  items: StructuredOpportunitySuggestion[]
  degraded: boolean
  warnings: string[]
}

export interface OpportunitySuggestion {
  hotspotId: string
  title: string
  angle: string
  reason: string
}

interface ModelCallLogContext {
  action: string
  targetType?: string
  targetId?: string
  targetTitle?: string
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
    private readonly operationLogs: OperationLogsService,
  ) {}

  /**
   * 按用途路由全部启用模型（优先级降序）：用途匹配或通用模型最高，其余启用模型其次。
   * 同优先级按创建时间升序（先注册优先），保证顺序稳定可测。
   */
  async pickModels(purpose: ModelPurpose) {
    const all = await this.prisma.modelConfig.findMany({ where: { status: 'active' } })
    const rank = (m: { purposes?: unknown }): number => {
      const purposes = Array.isArray(m.purposes) ? (m.purposes as string[]) : []
      return purposes.includes(purpose) || purposes.includes(ModelPurpose.General) ? 0 : 1
    }
    return all.sort((a, b) => {
      const r = rank(a) - rank(b)
      if (r !== 0) return r
      return (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0)
    })
  }

  /** 按用途选择优先级最高的启用模型 */
  async pickModel(purpose: ModelPurpose) {
    const [first] = await this.pickModels(purpose)
    return first ?? null
  }

  /**
   * 生成初稿：按用途回退遍历启用模型，逐个尝试真实调用；
   * 全部失败或无可用模型时才降级 mock（返回 degraded=true），保证创作流程不中断。
   */
  async generateArticle(ctx: GenerateArticleContext): Promise<GenerateArticleResult> {
    const candidates = ctx.modelId
      ? await this.prisma.modelConfig
          .findUnique({ where: { id: ctx.modelId } })
          .then((m) => (m ? [m] : []))
      : await this.pickModels(ModelPurpose.GenerateDraft)

    let attemptedId: string | null = null
    for (const model of candidates) {
      attemptedId = model.id
      if (!this.isRealKey(model.apiKeyEncrypted)) continue
      try {
        const result = await this.callModel(model, ctx)
        return { ...result, degraded: false }
      } catch {
        // 回退尝试下一个启用模型；全部失败后降级 mock，保留用户上下文
      }
    }
    await this.recordDegradedLog({
      action: 'generate_draft',
      attemptedModelId: attemptedId,
      reason: '无可用真实模型或全部候选模型调用失败',
    })
    return { ...this.mockGenerate(ctx, attemptedId), degraded: true }
  }

  async rewriteArticle(input: RewriteArticleInput): Promise<RewriteArticleResult> {
    const candidates = await this.resolveRewriteCandidates(input.modelId)
    if (!candidates.length) throw new BadRequestException('没有可用的文章改写模型')

    const materialContext = input.materials
      .slice(0, 12)
      .map((item, index) =>
        [
          `${index + 1}. ${item.title}`,
          item.summary ? `摘要：${item.summary.slice(0, 500)}` : '',
          item.excerpt ? `摘录：${item.excerpt.slice(0, 1500)}` : '',
          item.sourceUrl ? `来源：${item.sourceUrl}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      )
      .join('\n\n')
    const prompt = [
      '你是文章改写助手。请严格根据用户指令修改给定文章。',
      '只返回修改后的完整 Markdown，不要解释，不要使用包裹全文的代码围栏。',
      '不得编造素材中没有的事实；无法确认时保留原文或明确表达不确定。',
      input.style ? `写作风格「${input.style.name}」：${input.style.prompt}` : '',
      materialContext ? `引用素材：\n${materialContext}` : '引用素材：无',
      `用户指令：${input.instruction}`,
      `当前文章：\n${input.markdown}`,
    ]
      .filter(Boolean)
      .join('\n\n')

    let lastError: unknown
    for (const candidate of candidates) {
      try {
        const markdown = (
          await this.callModelText(candidate, prompt, undefined, {
            action: 'rewrite',
          })
        )
          .trim()
          .replace(/^```(?:markdown|md)?\s*/i, '')
          .replace(/\s*```$/, '')
          .trim()
        if (!markdown) throw new Error('模型返回为空')
        return { markdown, modelConfigId: candidate.id }
      } catch (error) {
        lastError = error
        if (input.modelId) break
      }
    }

    throw new BadRequestException(
      `AI 改写失败：${lastError instanceof Error ? lastError.message : '未知错误'}`,
    )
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
          undefined,
          {
            action: 'summarize',
            targetType: 'material',
            targetId: materialId,
            targetTitle: material.title,
          },
        )
      } catch {
        summary = this.mockSummary(text)
        await this.recordDegradedLog({
          action: 'summarize',
          targetType: 'material',
          targetId: materialId,
          targetTitle: material.title,
          attemptedModelId: model?.id,
          reason: '真实模型调用失败',
        })
      }
    } else {
      summary = this.mockSummary(text)
      await this.recordDegradedLog({
        action: 'summarize',
        targetType: 'material',
        targetId: materialId,
        targetTitle: material.title,
        attemptedModelId: model?.id,
        reason: '未配置可用模型',
      })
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
      take: RECOMMENDATION_HOTSPOT_INPUT_LIMIT,
    })
    return this.recommendOpportunities({
      strategy: strategy
        ? {
            id: strategy.id,
            name: strategy.name,
            industry: strategy.industry,
            description: strategy.description,
            audience: strategy.audience,
            businessGoal: strategy.businessGoal,
            painPoints: strategy.painPoints,
            angles: strategy.angles,
            tone: strategy.tone,
            includeKeywords: strategy.includeKeywords,
            excludeKeywords: strategy.excludeKeywords,
            relevanceMode: strategy.relevanceMode,
          }
        : null,
      hotspots: hotspots.map((h) => ({
        id: h.id,
        title: h.title,
        keyword: h.keyword,
        keywords: h.keywords,
        summary: h.summary,
        sourceText: h.sourceText,
        heatScore: h.heatScore,
        collectedAt: h.collectedAt,
      })),
      limit: dto.limit,
    })
  }

  /** 创作角度推荐：仅路由 purposes 含 recommend_opportunities 的启用真实模型（不跨用途降级） */
  async recommendOpportunities(
    input: RecommendOpportunitiesInput,
  ): Promise<OpportunitySuggestion[]> {
    const limit = input.limit ?? 10
    const hotspots = input.hotspots.slice(0, RECOMMENDATION_HOTSPOT_INPUT_LIMIT)
    const strategy = input.strategy
    const [model] = await this.pickStrictRecommendModels()
    if (!model) throw new BadRequestException('未配置可用的内容推荐模型')

    const prompt = [
      `你是内容选题策划助手。请根据当前内容策略和候选热点，推荐 ${limit} 个可执行的创作角度。`,
      this.buildRecommendationContext(strategy, hotspots),
      '【创作要求】',
      '1. 标题必须面向目标受众重新创作，不得逐字复用任一热点标题。',
      '2. 不得只在热点标题前后添加“解读”“分析”“如何看”等简单前后缀。',
      '3. 标题应体现目标受众、内容价值或独特切入点；角度描述具体创作切口。',
      '4. 推荐理由必须说明匹配了哪些策略字段和热点依据。',
      '【输出格式】',
      '每条输出一行，格式：标题 | 角度 | 推荐理由',
    ].join('\n')
    const text = await this.callModelText(model, prompt, undefined)
    return this.parseAngleLines(text, hotspots).slice(0, limit)
  }

  async recommendStructuredOpportunities(
    input: RecommendOpportunitiesInput,
  ): Promise<StructuredOpportunityResult> {
    const limit = input.limit ?? 5
    const hotspots = input.hotspots.slice(0, RECOMMENDATION_HOTSPOT_INPUT_LIMIT)
    const models = await this.pickStrictRecommendModels()
    const warnings: string[] = []
    let lastError: unknown = null

    // 无推荐用途模型 → 直接失败，不降级 mock
    if (!models.length) {
      throw new BadRequestException('未配置可用的内容推荐模型')
    }

    for (const model of models) {
      try {
        const text = await this.callModelText(
          model,
          this.buildRecommendationPrompt(input.strategy, hotspots, limit),
          undefined,
          {
            action: 'recommend_opportunities',
            targetType: 'ai_model',
            targetId: model.id,
            targetTitle: model.modelId,
          },
        )
        return {
          items: await this.parseStructuredRecommendations(text, hotspots, limit),
          degraded: false,
          warnings,
        }
      } catch (error) {
        lastError = error
      }
    }

    // 所有推荐用途模型均调用失败 → 抛出，不降级 mock、不跨用途回退
    throw lastError instanceof Error
      ? lastError
      : new Error('内容推荐模型调用失败')
  }

  /**
   * 严格限定推荐用途的启用模型：仅 purposes 含 recommend_opportunities 且为真实 Key 的模型
   * （不含 general/其他用途，不做跨用途降级），按创建时间升序保证顺序稳定可测。
   */
  private async pickStrictRecommendModels() {
    const all = await this.prisma.modelConfig.findMany({ where: { status: 'active' } })
    return all
      .filter((m) => {
        const purposes = Array.isArray(m.purposes) ? (m.purposes as string[]) : []
        return (
          purposes.includes(ModelPurpose.RecommendOpportunities) &&
          this.isRealKey(m.apiKeyEncrypted)
        )
      })
      .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0))
  }

  async parseStructuredRecommendationsForTest(
    text: string,
    hotspots: { id: string; title: string }[],
  ) {
    return this.parseStructuredRecommendations(text, hotspots, 10)
  }

  /**
   * 热点富化：为缺失摘要/关键词的热点生成 summary + keywords，写回并记录 trace。
   * - 文本来源 content ?? title（截 4000 字）
   * - 已有摘要（如少数派真实摘要）不覆盖；keywords 与已有标签合并去重
   * - 无可用模型降级 mock，不中断
   */
  async enrichHotspot(hotspotId: string): Promise<{ summary: string; keywords: string[] }> {
    const hotspot = await this.prisma.hotspot.findUnique({ where: { id: hotspotId } })
    if (!hotspot) throw new NotFoundException('热点不存在')

    // hotspot.keywords 在 Prisma 中是 Json 字段，元素需窄化为 string[]
    const existingKeywords: string[] = Array.isArray(hotspot.keywords)
      ? hotspot.keywords.filter((k): k is string => typeof k === 'string')
      : hotspot.keywords
        ? [String(hotspot.keywords)]
        : []
    // 摘要缺失或关键词不足才需要富化
    if (hotspot.summary && existingKeywords.length >= 2) {
      return { summary: hotspot.summary, keywords: existingKeywords }
    }

    const text = (hotspot.content ?? hotspot.title ?? '').trim().slice(0, 4000)
    const fallback = {
      summary: hotspot.summary ?? this.mockSummary(text),
      keywords: [...existingKeywords, ...this.mockKeywords(text)],
    }

    const model = await this.pickModel(ModelPurpose.Summarize)
    let summary = hotspot.summary ?? ''
    let keywords: string[] = existingKeywords
    if (model && this.isRealKey(model.apiKeyEncrypted)) {
      try {
        const prompt = [
          '请根据以下热点信息生成创作素材：',
          text,
          '',
          '输出要求，每行一个：',
          '摘要：不超过 80 字的一句话摘要',
          '关键词：3-5 个中文关键词，用逗号分隔',
        ].join('\n')
        const parsed = this.parseEnrich(
          await this.callModelText(model, prompt, undefined, {
            action: 'enrich_hotspot',
            targetType: 'hotspot',
            targetId: hotspotId,
            targetTitle: hotspot.title,
          }),
          fallback,
        )
        summary = parsed.summary
        keywords = parsed.keywords
      } catch {
        summary = fallback.summary
        keywords = fallback.keywords
        await this.recordDegradedLog({
          action: 'enrich_hotspot',
          targetType: 'hotspot',
          targetId: hotspotId,
          targetTitle: hotspot.title,
          attemptedModelId: model?.id,
          reason: '真实模型调用失败',
        })
      }
    } else {
      summary = fallback.summary
      keywords = fallback.keywords
      await this.recordDegradedLog({
        action: 'enrich_hotspot',
        targetType: 'hotspot',
        targetId: hotspotId,
        targetTitle: hotspot.title,
        attemptedModelId: model?.id,
        reason: '未配置可用模型',
      })
    }

    const merged = Array.from(new Set([...existingKeywords, ...keywords])).slice(0, 6)
    await this.prisma.hotspot.update({
      where: { id: hotspotId },
      data: { ...(hotspot.summary ? {} : { summary }), keywords: merged },
    })

    await this.prisma.generationTrace.create({
      data: {
        targetType: GenerationTargetType.Hotspot,
        targetId: hotspotId,
        action: GenerationAction.Summarize,
        modelConfigId: model?.id ?? null,
        requestSnapshot: { textLength: text.length },
        responseSnapshot: { summaryLength: summary.length, keywordCount: merged.length },
        status: GenerationStatus.Success,
      },
    })
    return { summary: hotspot.summary ?? summary, keywords: merged }
  }

  /** 解析「摘要：… / 关键词：…」格式的富化结果，缺失时回退 fallback */
  private parseEnrich(
    text: string,
    fallback: { summary: string; keywords: string[] },
  ): { summary: string; keywords: string[] } {
    let summary = ''
    const keywords: string[] = []
    for (const line of text.split('\n')) {
      const s = line.trim()
      if (/^摘要[:：]?/.test(s)) summary = s.replace(/^摘要[:：]?\s*/, '').trim()
      if (/^关键词[:：]?/.test(s)) {
        keywords.push(
          ...s
            .replace(/^关键词[:：]?\s*/, '')
            .split(/[,，]/)
            .map((k) => k.trim())
            .filter(Boolean),
        )
      }
    }
    return {
      summary: summary || fallback.summary,
      keywords: keywords.length ? keywords.slice(0, 6) : fallback.keywords,
    }
  }

  /** mock 关键词：标题首个语义段 + 标题前段兜底 */
  private mockKeywords(text: string): string[] {
    const t = text.trim()
    if (!t) return []
    const seg = t.split(/[丨|,，。！？!?：:\s]/)[0]?.trim()
    const kw = seg && seg.length >= 2 ? seg.slice(0, 20) : t.slice(0, 20)
    return Array.from(new Set([kw, t.slice(0, 12)].filter(Boolean)))
  }

  /** 真实模型单文本调用，返回原始文本 */
  private async callModelText(
    model: {
      id: string
      protocol: string
      baseUrl: string
      modelId: string
      apiKeyEncrypted: string
      maxTokens?: number | null
    },
    prompt: string,
    maxTokens?: number,
    logContext?: ModelCallLogContext,
  ): Promise<string> {
    const resolvedMaxTokens = maxTokens ?? model.maxTokens ?? 4000
    const apiKey = this.crypto.decrypt(model.apiKeyEncrypted)
    const url =
      model.protocol === 'anthropic'
        ? `${model.baseUrl}/messages`
        : `${model.baseUrl}/chat/completions`
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    // DeepSeek V4 Flash 默认开启思考；按协议显式关闭，避免思考内容耗尽输出 token。
    const isDeepSeekV4Flash =
      model.modelId.trim().toLowerCase() === 'deepseek-v4-flash'
    const disableAnthropicThinking =
      isDeepSeekV4Flash && model.protocol === ModelProtocol.Anthropic
    const disableOpenAiThinking =
      isDeepSeekV4Flash && model.protocol === ModelProtocol.OpenaiCompatible
    const payload: Record<string, unknown> =
      model.protocol === 'anthropic'
        ? {
            model: model.modelId,
            max_tokens: resolvedMaxTokens,
            messages: [{ role: 'user', content: prompt }],
            ...(disableAnthropicThinking
              ? { thinking: { type: 'disabled' } }
              : {}),
          }
        : {
            model: model.modelId,
            max_tokens: resolvedMaxTokens,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.7,
            ...(disableOpenAiThinking
              ? { thinking: { type: 'disabled' } }
              : {}),
          }
    if (model.protocol === 'anthropic') {
      headers['x-api-key'] = apiKey
      headers['anthropic-version'] = '2023-06-01'
    } else {
      headers.Authorization = `Bearer ${apiKey}`
    }

    const requestBodyText = JSON.stringify(payload)
    const loggedHeaders = {
      'Content-Type': headers['Content-Type'],
      ...(model.protocol === 'anthropic'
        ? {
            'x-api-key': '[REDACTED]',
            'anthropic-version': headers['anthropic-version'],
          }
        : { Authorization: '[REDACTED]' }),
    }
    const startedAt = Date.now()
    let responseStatus: number | null = null
    let responseStatusText: string | null = null
    let responseBodyText = ''
    let logged = false

    const recordModelCall = async (
      result: OperationResult,
      error?: unknown,
    ) => {
      if (!logContext || logged) return
      logged = true
      await this.operationLogs.record({
        actorType: OperationActorType.Ai,
        module: 'ai',
        action: logContext.action,
        result,
        targetType: logContext.targetType ?? 'ai_model',
        targetId: logContext.targetId ?? model.id,
        targetTitle: logContext.targetTitle ?? model.modelId,
        summary: `AI 模型调用：${model.modelId}`,
        detail: {
          request: {
            method: 'POST',
            url,
            protocol: model.protocol,
            model: model.modelId,
            headers: loggedHeaders,
            maxTokens: resolvedMaxTokens,
            requestContent: prompt,
            payloadText: requestBodyText,
          },
          response: {
            status: responseStatus,
            statusText: responseStatusText,
            bodyText: responseBodyText,
          },
        },
        durationMs: Date.now() - startedAt,
        errorCode:
          result === OperationResult.Failed &&
          responseStatus !== null &&
          responseStatus >= 400
            ? `HTTP_${responseStatus}`
            : result === OperationResult.Failed
              ? 'MODEL_CALL_ERROR'
              : null,
        errorMessage:
          result === OperationResult.Failed
            ? error instanceof Error
              ? error.message
              : String(error ?? '模型调用失败')
            : null,
      })
    }

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: requestBodyText,
        // 本地代理网关转发较慢，且结构化推荐输出较长（5 条 JSON）：30s 实测不足，放宽到 90s
        signal: AbortSignal.timeout(90000),
      })
      responseStatus = res.status ?? null
      responseStatusText = res.statusText ?? null
      responseBodyText =
        typeof res.text === 'function'
          ? await res.text()
          : JSON.stringify(await res.json())

      if (!res.ok) {
        const error = new Error(`模型调用失败: ${res.status}`)
        await recordModelCall(OperationResult.Failed, error)
        throw error
      }

      const json = JSON.parse(responseBodyText) as {
        content?: { type?: string; text?: string; thinking?: string }[]
        choices?: { message?: { content?: string } }[]
      }
      const anthropicText =
        json.content?.find((item) => item.type === 'text' && item.text)?.text ??
        json.content?.find((item) => item.text)?.text
      const text = (json.choices?.[0]?.message?.content ?? anthropicText ?? '') as string
      if (!text.trim()) {
        // 思考模型 max_tokens 预算耗尽时常只返回 thinking 块（无 text 块）——给出明确错误而非「模型返回为空」
        const hasThinking = json.content?.some(
          (item) => item.type === 'thinking' && item.thinking,
        )
        throw new Error(
          hasThinking
            ? '模型仅返回思考内容，未生成最终回答（可能 max_tokens 不足）'
            : '模型返回为空',
        )
      }
      await recordModelCall(OperationResult.Success)
      return text
    } catch (error) {
      await recordModelCall(OperationResult.Failed, error)
      throw error
    }
  }

  /** 初稿：真实模型调用（复用 callModelText + 标题兜底） */
  private async callModel(
    model: { id: string; protocol: string; baseUrl: string; modelId: string; apiKeyEncrypted: string },
    ctx: GenerateArticleContext,
  ): Promise<GenerateArticleResult> {
    const body = this.stripLeadingMarkdownTitle(
      await this.callModelText(model, this.buildPrompt(ctx), undefined, {
        action: 'generate_draft',
      }),
    )
    return {
      title: this.fallbackTitle(ctx),
      body,
      summary: ctx.summary ?? '',
      keywords: ctx.tags ?? [],
      modelConfigId: model.id,
      degraded: false,
    }
  }

  /** 标题兜底：空标题时用素材或默认文案 */
  private fallbackTitle(ctx: GenerateArticleContext): string {
    const t = ctx.title?.trim()
    if (t) return t
    if (ctx.materialTitles) return `${ctx.materialTitles}的创作灵感`
    return '新文章初稿'
  }

  /** 降级 mock 时记录 partial_success 操作日志（无请求/响应体），便于排查降级原因 */
  private async recordDegradedLog(input: {
    action: string
    targetType?: string
    targetId?: string | null
    targetTitle?: string | null
    attemptedModelId?: string | null
    reason: string
  }) {
    await this.operationLogs.record({
      actorType: OperationActorType.Ai,
      module: 'ai',
      action: input.action,
      result: OperationResult.PartialSuccess,
      targetType: input.targetType ?? 'ai_model',
      targetId: input.targetId ?? input.attemptedModelId ?? null,
      targetTitle: input.targetTitle ?? null,
      summary: `AI 操作降级为规则 mock：${input.reason}`,
      detail: {
        degraded: true,
        reason: input.reason,
        attemptedModelId: input.attemptedModelId ?? null,
      },
    })
  }

  /** 规则 mock 生成初稿 */
  private mockGenerate(
    ctx: GenerateArticleContext,
    modelConfigId: string | null,
  ): GenerateArticleResult {
    const title = this.fallbackTitle(ctx)
    const body = [
      `基于引用素材${ctx.materialTitles ? `（${ctx.materialTitles}）` : ''}生成的内容草稿。`,
      '',
      '## 正文',
      '',
      ctx.strategyPrompt ? `内容策略：${ctx.strategyPrompt}` : '',
      ctx.stylePrompt ? `风格要求：${ctx.stylePrompt}` : '',
      '这里是 AI 生成的正文。接入真实模型后，将根据素材、策略与风格生成完整正文。',
      ctx.instruction ? `用户补充要求：${ctx.instruction}` : '',
    ]
      .filter(Boolean)
      .join('\n')
    return {
      title,
      body,
      summary: ctx.summary ?? '',
      keywords: ctx.tags ?? [],
      modelConfigId,
      degraded: true,
    }
  }

  /** mock 摘要：截取正文前 120 字（诚实截断，非伪造） */
  private mockSummary(text: string): string {
    const plain = text.replace(/\s+/g, ' ').trim()
    if (!plain) return '暂无内容可摘要'
    return plain.length > 120 ? `${plain.slice(0, 120)}…` : plain
  }

  private formatPromptValue(value: unknown, fallback = '未设置') {
    if (typeof value === 'string' && value.trim()) return value.trim()
    return fallback
  }

  private formatPromptKeywords(value: unknown, fallback = '未设置') {
    if (!Array.isArray(value)) return fallback
    const items = value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
    return items.length ? items.join('、') : fallback
  }

  private formatHotspotSummary(summary: string | null | undefined) {
    const normalized = summary?.replace(/\s+/g, ' ').trim() ?? ''
    if (!normalized) return '未提供'
    return normalized.length > HOTSPOT_SUMMARY_LIMIT
      ? `${normalized.slice(0, HOTSPOT_SUMMARY_LIMIT)}…`
      : normalized
  }

  private buildRecommendationContext(
    strategy: RecommendOpportunitiesInput['strategy'],
    hotspots: RecommendOpportunitiesInput['hotspots'],
  ) {
    const strategyLines = [
      `策略名称：${this.formatPromptValue(strategy?.name, '通用')}`,
      `行业：${this.formatPromptValue(strategy?.industry)}`,
      `策略说明：${this.formatPromptValue(strategy?.description)}`,
      `目标受众：${this.formatPromptValue(strategy?.audience)}`,
      `业务目标：${this.formatPromptValue(strategy?.businessGoal)}`,
      `受众痛点：${this.formatPromptValue(strategy?.painPoints)}`,
      `建议角度：${this.formatPromptValue(strategy?.angles)}`,
      `表达语气：${this.formatPromptValue(strategy?.tone)}`,
      `包含关键词：${this.formatPromptKeywords(strategy?.includeKeywords)}`,
      `排除关键词：${this.formatPromptKeywords(strategy?.excludeKeywords)}`,
      `相关性模式：${this.formatPromptValue(strategy?.relevanceMode)}`,
    ]
    const hotspotBlocks = hotspots.map((hotspot, index) =>
      [
        `热点 ${index + 1}`,
        `- ID：${hotspot.id}`,
        `- 标题：${hotspot.title}`,
        `- 主关键词：${this.formatPromptValue(hotspot.keyword, '未提供')}`,
        `- 关键词：${this.formatPromptKeywords(hotspot.keywords, '未提供')}`,
        `- 摘要：${this.formatHotspotSummary(hotspot.summary)}`,
        `- 来源：${this.formatPromptValue(hotspot.sourceText, '未提供')}`,
        `- 热度：${hotspot.heatScore ?? '未提供'}`,
        `- 采集时间：${this.formatPromptValue(hotspot.collectedAt, '未提供')}`,
      ].join('\n'),
    )
    return ['【当前内容策略】', ...strategyLines, '【候选热点】', ...hotspotBlocks].join(
      '\n',
    )
  }

  private buildRecommendationPrompt(
    strategy: RecommendOpportunitiesInput['strategy'],
    hotspots: RecommendOpportunitiesInput['hotspots'],
    limit: number,
  ) {
    return [
      `你是内容选题策划助手。请根据当前内容策略和候选热点，生成 ${limit} 个可执行的创作角度。`,
      this.buildRecommendationContext(strategy, hotspots),
      '【创作要求】',
      '1. title 必须是面向目标受众重新创作的全新选题标题，不是热点原文标题。',
      '2. 不得逐字复用任一热点标题，也不得只在热点标题前后添加“解读”“分析”“如何看”等简单前后缀。',
      '3. 标题应体现目标受众、内容价值或独特切入点；angle 描述具体创作切口，不得与 title 重复。',
      '4. 推荐理由必须说明匹配了哪些策略字段和热点依据。',
      '5. 每个角度关联 1-3 个热点；只能使用给定热点 ID；不得编造热点。',
      '【输出格式】',
      '只输出 JSON，不要 Markdown。格式：{"items":[{"title":"...","angle":"...","reason":"...","score":80,"hotspots":[{"id":"h1","role":"primary","relevanceScore":90}]}]}',
    ].join('\n')
  }

  private async parseStructuredRecommendations(
    text: string,
    hotspots: { id: string; title: string }[],
    limit: number,
  ): Promise<StructuredOpportunitySuggestion[]> {
    const knownIds = new Set(hotspots.map((item) => item.id))
    const jsonText = text
      .trim()
      .replace(/^```(?:json)?/i, '')
      .replace(/```$/i, '')
      .trim()
    const parsed = JSON.parse(jsonText) as { items?: unknown[] }
    if (!Array.isArray(parsed.items)) {
      throw new Error('structured recommendation items missing')
    }
    return parsed.items.slice(0, limit).map((raw) => {
      const item = raw as {
        title?: unknown
        angle?: unknown
        reason?: unknown
        score?: unknown
        hotspots?: unknown[]
      }
      const evidence = Array.isArray(item.hotspots) ? item.hotspots : []
      const mappedHotspots = evidence.map((rawHotspot, index) => {
        const hotspot = rawHotspot as {
          id?: unknown
          hotspotId?: unknown
          role?: unknown
          relevanceScore?: unknown
        }
        const hotspotId = String(hotspot.id ?? hotspot.hotspotId ?? '')
        if (!knownIds.has(hotspotId)) {
          throw new Error(`unknown hotspot id: ${hotspotId}`)
        }
        const role = ['primary', 'context', 'evidence'].includes(
          String(hotspot.role),
        )
          ? (hotspot.role as 'primary' | 'context' | 'evidence')
          : index === 0
            ? 'primary'
            : 'context'
        return {
          hotspotId,
          role,
          relevanceScore: Number(hotspot.relevanceScore ?? 70),
        }
      })
      if (!mappedHotspots.length) throw new Error('recommendation has no hotspots')
      return {
        title: String(item.title ?? ''),
        angle: String(item.angle ?? item.title ?? ''),
        reason: String(item.reason ?? ''),
        score: Math.max(0, Math.min(100, Number(item.score ?? 70))),
        hotspots: mappedHotspots,
      }
    })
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
      '请根据以下上下文生成文章正文初稿。文章标题由编辑器顶部的独立标题字段管理。',
      `文章标题（仅供理解主题，禁止输出）：${ctx.title ?? '（待定）'}`,
      `引用素材：${ctx.materialContext || ctx.materialTitles || '无'}`,
      ctx.strategyPrompt ? `内容策略要求：${ctx.strategyPrompt}` : '',
      ctx.stylePrompt ? `风格要求：${ctx.stylePrompt}` : '',
      ctx.instruction ? `用户补充要求：${ctx.instruction}` : '',
      '输出要求：只返回正文 Markdown，不要输出文章标题，不要输出开头的一级标题（# 标题）；可以使用二级及以下小节标题、列表和引用；不要输出 HTML 标签或包裹全文的代码围栏。',
    ]
      .filter(Boolean)
      .join('\n')
  }

  /** 顶部标题是文章唯一标题，清理模型偶尔返回的开头一级标题。 */
  private stripLeadingMarkdownTitle(markdown: string): string {
    return markdown
      .replace(/^\uFEFF?\s*#(?!#)\s+.+?(?:\r?\n|$)\s*/, '')
      .trim()
  }

  private supportsPurpose(model: { purposes?: unknown }, purpose: ModelPurpose): boolean {
    const purposes = Array.isArray(model.purposes) ? model.purposes : []
    return purposes.includes(purpose) || purposes.includes(ModelPurpose.General)
  }

  private async resolveRewriteCandidates(explicitId?: string | null) {
    if (explicitId) {
      const selected = await this.prisma.modelConfig.findUnique({ where: { id: explicitId } })
      if (
        !selected ||
        selected.status !== 'active' ||
        !this.supportsPurpose(selected, ModelPurpose.Rewrite) ||
        !this.isRealKey(selected.apiKeyEncrypted)
      ) {
        throw new BadRequestException('所选模型不可用于文章改写')
      }
      return [selected]
    }

    const active = await this.prisma.modelConfig.findMany({ where: { status: 'active' } })
    return active.filter(
      (item) =>
        this.supportsPurpose(item, ModelPurpose.Rewrite) &&
        this.isRealKey(item.apiKeyEncrypted),
    )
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
