import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaService } from '../../prisma/prisma.service'
import { CryptoService } from '../../security/crypto.service'
import { isTestPlaceholderKey } from '../../security/key-utils'
import {
  GenerationAction,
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

/**
 * AI 服务：统一模型调用入口。
 * - 优先使用启用模型的真实 HTTP 调用（openai_compatible / anthropic）
 * - 无可用模型或调用失败时降级为规则 mock，保证创作流程不中断
 * - 每次调用写入 GenerationTrace（由调用方或本服务记录）
 */
@Injectable()
export class AIService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly config: ConfigService,
  ) {}

  /** 生成初稿：真实模型优先，失败降级 mock */
  async generateArticle(ctx: GenerateArticleContext): Promise<GenerateArticleResult> {
    const model = ctx.modelId
      ? await this.prisma.modelConfig.findUnique({ where: { id: ctx.modelId } })
      : // 未指定模型时，按用途路由：优先初稿生成/通用，其次任意启用模型
        ((await this.prisma.modelConfig.findFirst({
          where: {
            status: 'active',
            purpose: {
              in: [ModelPurpose.GenerateDraft, ModelPurpose.General],
            },
          },
        })) ??
          (await this.prisma.modelConfig.findFirst({
            where: { status: 'active' },
          })))

    if (model && this.isRealKey(model.apiKeyEncrypted)) {
      try {
        return await this.callModel(model, ctx)
      } catch {
        // 降级 mock，保留用户上下文
      }
    }
    return this.mockGenerate(ctx, model?.id ?? null)
  }

  /** 真实模型调用（openai_compatible / anthropic） */
  private async callModel(
    model: { id: string; protocol: string; baseUrl: string; modelId: string; apiKeyEncrypted: string },
    ctx: GenerateArticleContext,
  ): Promise<GenerateArticleResult> {
    const apiKey = this.crypto.decrypt(model.apiKeyEncrypted)
    const prompt = this.buildPrompt(ctx)
    const url =
      model.protocol === 'anthropic'
        ? `${model.baseUrl}/messages`
        : `${model.baseUrl}/chat/completions`

    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    const payload: Record<string, unknown> =
      model.protocol === 'anthropic'
        ? {
            model: model.modelId,
            max_tokens: 2000,
            messages: [{ role: 'user', content: prompt }],
            'x-api-key': apiKey,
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

    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(30000) })
    if (!res.ok) throw new Error(`模型调用失败: ${res.status}`)
    const json = (await res.json()) as {
      content?: { text?: string }[]
      choices?: { message?: { content?: string } }[]
    }
    const body = (json.choices?.[0]?.message?.content ??
      json.content?.[0]?.text ??
      '') as string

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

  /** 规则 mock 生成 */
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
   * 种子/测试数据使用包含 test 的占位 key（如 sk-test-* / sk-ant-test-*），解密后含 test 视为非真实，
   * 避免用假 key 打外部模型 API。真实用户在模型管理填写正式 key 后自动启用真实调用。
   */
  private isRealKey(encrypted: string): boolean {
    try {
      return !isTestPlaceholderKey(this.crypto.decrypt(encrypted))
    } catch {
      return false
    }
  }
}
