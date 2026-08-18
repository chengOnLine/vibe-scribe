import { Test, TestingModule } from '@nestjs/testing'
import { ConfigService } from '@nestjs/config'
import { AIService } from './ai.service'
import { PrismaService } from '../../prisma/prisma.service'
import { CryptoService } from '../../security/crypto.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'
import {
  ModelProtocol,
  OperationActorType,
  OperationResult,
} from '@vibe-scribe/shared'

function createMockPrisma() {
  return {
    modelConfig: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    material: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    generationTrace: { create: jest.fn() },
    contentStrategy: { findUnique: jest.fn(), findFirst: jest.fn() },
    hotspot: { findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  }
}

function createCrypto() {
  const config = { get: () => 'test-key' } as unknown as { get(): string }
  return new CryptoService(config as never)
}

describe('AIService 模型调用与 mock 降级', () => {
  let service: AIService
  let prisma: ReturnType<typeof createMockPrisma>
  let operationLogs: { record: jest.Mock }
  const crypto = createCrypto()
  const ctx = {
    articleId: 'a1',
    title: null,
    summary: null,
    tags: [],
    materialTitles: '素材A',
    strategyPrompt: null,
    stylePrompt: null,
    modelId: null,
    instruction: null,
  }

  const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({ choices: [{ message: { content: '真实模型正文' } }] }),
  } as never)

  beforeEach(async () => {
    fetchSpy.mockClear()
    operationLogs = { record: jest.fn().mockResolvedValue(undefined) }
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AIService,
        { provide: PrismaService, useValue: createMockPrisma() },
        { provide: CryptoService, useValue: crypto },
        { provide: ConfigService, useValue: { get: () => 'test-key' } },
        { provide: OperationLogsService, useValue: operationLogs },
      ],
    }).compile()

    service = module.get<AIService>(AIService)
    prisma = module.get(PrismaService)
  })

  it('测试 key（含 test）不会发起真实模型调用，直接走 mock', async () => {
    const testModel = {
      id: 'm-test',
      protocol: 'openai_compatible',
      name: '测试模型',
      modelId: 'gpt-test',
      baseUrl: 'https://api.test.com/v1',
      apiKeyEncrypted: crypto.encrypt('sk-test-placeholder-key'),
    }
    prisma.modelConfig.findMany.mockResolvedValue([testModel])

    const result = await service.generateArticle(ctx)

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(result.body).toContain('AI 生成的正文')
    expect(result.modelConfigId).toBe('m-test')
  })

  it('真实 key 会尝试调用模型，失败时降级 mock 且不中断', async () => {
    const realModel = {
      id: 'm-real',
      protocol: 'openai_compatible',
      name: '真实模型',
      modelId: 'gpt-4o',
      baseUrl: 'https://api.openai.com/v1',
      apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
    }
    prisma.modelConfig.findMany.mockResolvedValue([realModel])
    fetchSpy.mockRejectedValue(new Error('network down'))

    const result = await service.generateArticle(ctx)

    expect(fetchSpy).toHaveBeenCalled()
    expect(result.body).toContain('AI 生成的正文') // 降级 mock
  })

  it('无可用模型时直接走 mock', async () => {
    prisma.modelConfig.findMany.mockResolvedValue([])
    const result = await service.generateArticle(ctx)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(result.modelConfigId).toBeNull()
  })

  it('mock 初稿为 Markdown 正文：不重复输出一级标题', async () => {
    prisma.modelConfig.findMany.mockResolvedValue([])
    const result = await service.generateArticle(ctx)
    expect(result.body).not.toMatch(/^\s*#(?!#)\s+/)
    expect(result.body).toContain('## 正文')
    expect(result.body).not.toMatch(/<h\d|<p|<ul/i)
  })

  it('真实模型即使返回开头一级标题，也只保留正文', async () => {
    prisma.modelConfig.findUnique.mockResolvedValue({
      id: 'model-1',
      protocol: 'openai_compatible',
      modelId: 'draft-model',
      baseUrl: 'https://api.example.com/v1',
      apiKeyEncrypted: crypto.encrypt('sk-real-draft-key-abcdefgh'),
    })
    fetchSpy.mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '# 模型生成标题\n\n正文第一段\n\n## 正文小节' } }],
      }),
    } as never)

    const result = await service.generateArticle({ ...ctx, modelId: 'model-1' })

    expect(result.body).toBe('正文第一段\n\n## 正文小节')
  })

  it('按用途路由：优先初稿生成/通用模型，而非任意启用模型', async () => {
    const draftModel = {
      id: 'm-draft',
      protocol: 'openai_compatible',
      name: '初稿模型',
      modelId: 'gpt-draft',
      baseUrl: 'https://api.test.com/v1',
      apiKeyEncrypted: crypto.encrypt('sk-real-draft-key-abcdefgh'),
      purposes: ['generate_draft'],
      createdAt: new Date('2024-01-01'),
    }
    const generalModel = {
      id: 'm-gen',
      protocol: 'openai_compatible',
      name: '通用模型',
      modelId: 'gpt-gen',
      baseUrl: 'https://api.test.com/v1',
      apiKeyEncrypted: crypto.encrypt('sk-real-gen-key-abcdefgh'),
      purposes: ['general'],
      createdAt: new Date('2024-01-02'),
    }
    const otherModel = {
      id: 'm-check',
      protocol: 'openai_compatible',
      name: '检查模型',
      modelId: 'gpt-check',
      baseUrl: 'https://api.test.com/v1',
      apiKeyEncrypted: crypto.encrypt('sk-real-check-key-abcdefgh'),
      purposes: ['check_quality'],
      createdAt: new Date('2024-01-03'),
    }
    // DB 返回顺序任意，路由应按用途/通用优先，且先注册（createdAt 早）的用途模型优先
    prisma.modelConfig.findMany.mockResolvedValue([generalModel, otherModel, draftModel])
    fetchSpy.mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'ok' } }] }),
    } as never)

    const result = await service.generateArticle(ctx)

    expect(prisma.modelConfig.findMany).toHaveBeenCalledWith({
      where: { status: 'active' },
    })
    // generate_draft 模型优先于 general，且都优先于 check_quality
    expect(result.modelConfigId).toBe('m-draft')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('空标题时用素材标题兜底', async () => {
    prisma.modelConfig.findMany.mockResolvedValue([])
    const result = await service.generateArticle(ctx)
    expect(result.title).toBe('素材A的创作灵感')
  })

  it('includes material context while keeping strategy and style prompts separate', async () => {
    prisma.modelConfig.findUnique.mockResolvedValue({
      id: 'model-1',
      protocol: 'openai_compatible',
      modelId: 'draft-model',
      baseUrl: 'https://api.example.com/v1',
      apiKeyEncrypted: crypto.encrypt('sk-real-draft-key-abcdefgh'),
    })
    fetchSpy.mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '真实正文' } }] }),
    } as never)

    await service.generateArticle({
      ...ctx,
      modelId: 'model-1',
      materialContext:
        '素材标题\n摘要：已确认摘要\n正文：已确认正文\n来源：https://example.com',
      strategyPrompt: '策略：面向初级开发者；建议角度：实操',
      stylePrompt: '风格：结论先行，像同事交流',
    })

    const request = JSON.parse(String(fetchSpy.mock.calls[0][1].body)) as {
      messages: { content: string }[]
    }
    expect(request.messages[0].content).toContain('已确认正文')
    expect(request.messages[0].content).toContain('策略：面向初级开发者')
    expect(request.messages[0].content).toContain('风格：结论先行')
  })

  describe('generateArticle 失败回退链与 degraded 信号', () => {
    const realModel = (id: string, purposes: string[], createdAt?: Date) => ({
      id,
      protocol: 'openai_compatible',
      name: id,
      modelId: id,
      baseUrl: 'https://x.com/v1',
      apiKeyEncrypted: crypto.encrypt(`sk-real-${id}-abcdefghijklmnop`),
      purposes,
      createdAt,
    })

    it('首个模型失败时回退到下一个启用模型，成功则 degraded=false', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        realModel('m-bad', ['generate_draft']),
        realModel('m-good', ['generate_draft']),
      ])
      fetchSpy
        .mockRejectedValueOnce(new Error('HTTP 529 模型访问量过大'))
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ choices: [{ message: { content: '第二个模型生成的正文' } }] }),
        } as never)

      const result = await service.generateArticle(ctx)

      expect(fetchSpy).toHaveBeenCalledTimes(2)
      expect(result.body).toContain('第二个模型生成的正文')
      expect(result.degraded).toBe(false)
      expect(result.modelConfigId).toBe('m-good')
    })

    it('全部启用模型失败时降级 mock 并标记 degraded=true，记录最后尝试的模型', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        realModel('m1', ['generate_draft']),
        realModel('m2', ['generate_draft']),
      ])
      fetchSpy.mockRejectedValue(new Error('upstream down'))

      const result = await service.generateArticle(ctx)

      expect(fetchSpy).toHaveBeenCalledTimes(2)
      expect(result.body).toContain('AI 生成的正文') // 降级 mock
      expect(result.degraded).toBe(true)
      expect(result.modelConfigId).toBe('m2')
    })

    it('真实模型成功返回时 degraded=false', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([realModel('m-ok', ['generate_draft'])])
      fetchSpy.mockResolvedValue({
        ok: true,
        json: async () => ({ choices: [{ message: { content: '真实模型正文' } }] }),
      } as never)

      const result = await service.generateArticle(ctx)

      expect(result.body).toContain('真实模型正文')
      expect(result.degraded).toBe(false)
    })

    it('按用途路由排序：目标用途/通用模型优先于其他启用模型', async () => {
      // 同优先级（目标用途 / 通用）按先注册（createdAt 早）优先，且都优先于其他用途
      const draftModel = realModel('m-draft', ['generate_draft'], new Date('2024-01-01'))
      const generalModel = realModel('m-gen', ['general'], new Date('2024-01-02'))
      const otherModel = realModel('m-check', ['check_quality'], new Date('2024-01-03'))
      // DB 返回顺序任意：通用在前，但路由应优先目标用途，且先注册的用途模型在前
      prisma.modelConfig.findMany.mockResolvedValue([generalModel, draftModel, otherModel])
      fetchSpy.mockResolvedValue({
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'ok' } }] }),
      } as never)

      const result = await service.generateArticle(ctx)

      expect(prisma.modelConfig.findMany).toHaveBeenCalledWith({
        where: { status: 'active' },
      })
      expect(result.modelConfigId).toBe('m-draft')
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    })

    it('生成初稿真实调用成功时记录模型请求/响应日志', async () => {
      const realModel = {
        id: 'm-draft-log',
        protocol: 'openai_compatible',
        modelId: 'gpt-4o',
        baseUrl: 'https://api.openai.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-draft-log-abcdefgh'),
        purposes: ['generate_draft'],
      }
      const responseBody = JSON.stringify({
        choices: [{ message: { content: '生成的正文内容' } }],
      })
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => responseBody,
      } as never)

      await service.generateArticle(ctx)

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorType: OperationActorType.Ai,
          module: 'ai',
          action: 'generate_draft',
          result: OperationResult.Success,
          detail: expect.objectContaining({
            request: expect.objectContaining({
              payloadText: expect.stringContaining('生成文章正文初稿'),
              headers: expect.objectContaining({ Authorization: '[REDACTED]' }),
            }),
            response: expect.objectContaining({ bodyText: responseBody }),
          }),
        }),
      )
    })

    it('生成初稿全部模型失败降级 mock 时记录 partial_success 日志', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm1',
          protocol: 'openai_compatible',
          modelId: 'm1',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-m1-abcdefghijklmnop'),
          purposes: ['generate_draft'],
        },
        {
          id: 'm2',
          protocol: 'openai_compatible',
          modelId: 'm2',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-m2-abcdefghijklmnop'),
          purposes: ['generate_draft'],
        },
      ])
      fetchSpy.mockRejectedValue(new Error('upstream down'))

      const result = await service.generateArticle(ctx)

      expect(result.degraded).toBe(true)
      // 每条真实调用失败一条 failed 日志
      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'generate_draft',
          result: OperationResult.Failed,
          errorMessage: 'upstream down',
        }),
      )
      // 降级一条 partial_success，attemptedModelId 为最后尝试模型
      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'generate_draft',
          result: OperationResult.PartialSuccess,
          detail: expect.objectContaining({ degraded: true, attemptedModelId: 'm2' }),
        }),
      )
    })

    it('生成初稿使用模型绑定的 maxTokens', async () => {
      const realModel = {
        id: 'm-draft-max',
        protocol: 'anthropic',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.deepseek.com/anthropic',
        apiKeyEncrypted: crypto.encrypt('sk-real-draft-max-abcdefgh'),
        purposes: ['generate_draft'],
        maxTokens: 8192,
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({
            content: [{ type: 'text', text: '真实模型正文' }],
          }),
        } as never
      })

      await service.generateArticle(ctx)

      expect(bodies[0]).toContain('"max_tokens":8192')
    })

    it('生成初稿未配置 maxTokens 时回退默认 4000', async () => {
      const realModel = {
        id: 'm-draft-def',
        protocol: 'anthropic',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.deepseek.com/anthropic',
        apiKeyEncrypted: crypto.encrypt('sk-real-draft-def-abcdefgh'),
        purposes: ['generate_draft'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({
            content: [{ type: 'text', text: '真实模型正文' }],
          }),
        } as never
      })

      await service.generateArticle(ctx)

      expect(bodies[0]).toContain('"max_tokens":4000')
    })

    it('生成初稿 openai 兼容协议也发送模型绑定的 maxTokens', async () => {
      const realModel = {
        id: 'm-draft-oa-max',
        protocol: 'openai_compatible',
        modelId: 'gpt-4o',
        baseUrl: 'https://api.openai.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-draft-oa-max-abcdefgh'),
        purposes: ['generate_draft'],
        maxTokens: 8192,
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: '真实模型正文' } }] }),
        } as never
      })

      await service.generateArticle(ctx)

      expect(bodies[0]).toContain('"max_tokens":8192')
    })

    it('生成初稿 openai 兼容协议未配置 maxTokens 时回退默认 4000', async () => {
      const realModel = {
        id: 'm-draft-oa-def',
        protocol: 'openai_compatible',
        modelId: 'gpt-4o',
        baseUrl: 'https://api.openai.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-draft-oa-def-abcdefgh'),
        purposes: ['generate_draft'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: '真实模型正文' } }] }),
        } as never
      })

      await service.generateArticle(ctx)

      expect(bodies[0]).toContain('"max_tokens":4000')
    })
  })

  describe('rewriteArticle', () => {
    const model = (overrides: Record<string, unknown> = {}) => ({
      id: 'model-1',
      protocol: 'openai_compatible',
      name: '改写模型',
      modelId: 'rewrite-model',
      baseUrl: 'https://api.example.com/v1',
      apiKeyEncrypted: crypto.encrypt('sk-real-rewrite-key-abcdefgh'),
      status: 'active',
      purposes: ['rewrite'],
      createdAt: new Date('2026-01-01'),
      ...overrides,
    })
    const mockFetchMarkdown = (markdown: string) => {
      fetchSpy.mockResolvedValue({
        ok: true,
        json: async () => ({ choices: [{ message: { content: markdown } }] }),
      } as never)
    }
    const input = {
      articleId: 'article-1',
      markdown: '# 原文',
      instruction: '把标题改得更具体',
      materials: [{ title: '素材 A', summary: '摘要', excerpt: '正文摘录', sourceUrl: null }],
      style: { id: 'style-1', name: '简洁', prompt: '短句，结论先行' },
    }

    it('uses only active rewrite/general models in auto mode', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        model({ id: 'summarize', purposes: ['summarize'] }),
        model({ id: 'rewrite', purposes: ['rewrite'] }),
      ])
      mockFetchMarkdown('# 新标题\n\n原文')
      await expect(service.rewriteArticle(input)).resolves.toMatchObject({
        markdown: '# 新标题\n\n原文',
        modelConfigId: 'rewrite',
      })
    })

    it('改写成功时记录模型请求/响应日志', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm-rewrite',
          protocol: 'openai_compatible',
          modelId: 'rewrite-model',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-rewrite-log-abcdefgh'),
          purposes: ['rewrite'],
          createdAt: new Date('2026-01-01'),
        },
      ])
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify({ choices: [{ message: { content: '# 新标题\n\n正文' } }] }),
      } as never)

      await service.rewriteArticle({
        articleId: 'article-1',
        modelId: null,
        style: null,
        materials: [{ title: '素材 A', summary: '摘要', excerpt: '正文摘录', sourceUrl: null }],
        instruction: '精简表达',
        markdown: '# 原文\n\n旧正文',
      })

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorType: OperationActorType.Ai,
          module: 'ai',
          action: 'rewrite',
          result: OperationResult.Success,
          detail: expect.objectContaining({
            request: expect.objectContaining({
              payloadText: expect.stringContaining('精简表达'),
            }),
            response: expect.objectContaining({
              bodyText: expect.stringContaining('# 新标题'),
            }),
          }),
        }),
      )
    })

    it('改写使用模型绑定的 maxTokens', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm-rewrite-max',
          protocol: 'anthropic',
          modelId: 'deepseek-v4-flash',
          baseUrl: 'https://api.deepseek.com/anthropic',
          apiKeyEncrypted: crypto.encrypt('sk-real-rewrite-max-abcdefgh'),
          purposes: ['rewrite'],
          createdAt: new Date('2026-01-01'),
          maxTokens: 8192,
        },
      ])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => ({
            content: [{ type: 'text', text: '# 新标题\n\n正文' }],
          }),
        } as never
      })

      await service.rewriteArticle({
        articleId: 'article-1',
        modelId: null,
        style: null,
        materials: [{ title: '素材 A', summary: '摘要', excerpt: '正文摘录', sourceUrl: null }],
        instruction: '精简表达',
        markdown: '# 原文\n\n旧正文',
      })

      expect(bodies[0]).toContain('"max_tokens":8192')
    })

    it('rejects an explicit disabled or incompatible model without fallback', async () => {
      prisma.modelConfig.findUnique.mockResolvedValue(
        model({ id: 'disabled', status: 'disabled', purposes: ['rewrite'] }),
      )
      await expect(
        service.rewriteArticle({ ...input, modelId: 'disabled' }),
      ).rejects.toThrow('所选模型不可用于文章改写')
      expect(global.fetch).not.toHaveBeenCalled()
    })

    it('throws when every automatic candidate fails instead of returning fake prose', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        model({ id: 'rewrite', purposes: ['rewrite'] }),
      ])
      fetchSpy.mockRejectedValue(new Error('offline'))
      await expect(service.rewriteArticle(input)).rejects.toThrow('AI 改写失败')
    })
  })

  describe('summarizeMaterial 素材摘要', () => {
    it('测试 key 走 mock 摘要，写回 aiSummary 并记录 trace', async () => {
      prisma.material.findUnique.mockResolvedValue({
        id: 'mat-1',
        title: '测试素材',
        body: '这是一段用于测试的素材正文，包含了足够长的内容来验证摘要逻辑是否正常工作。'.repeat(5),
        description: null,
      })
      prisma.modelConfig.findMany.mockResolvedValue([{
        id: 'm-sum',
        protocol: 'openai_compatible',
        modelId: 'gpt-sum',
        baseUrl: 'https://x.com',
        apiKeyEncrypted: crypto.encrypt('sk-test-summary-key'),
        purposes: ['summarize'],
      }])
      prisma.generationTrace.create.mockResolvedValue({ id: 'trace-sum' })
      prisma.material.update.mockResolvedValue({})

      const result = await service.summarizeMaterial('mat-1')
      expect(result.summary).toContain('…')
      expect(result.traceId).toBe('trace-sum')
      expect(prisma.material.update).toHaveBeenCalledWith({
        where: { id: 'mat-1' },
        data: { aiSummary: result.summary },
      })
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('素材不存在抛 NotFound', async () => {
      prisma.material.findUnique.mockResolvedValue(null)
      await expect(service.summarizeMaterial('nope')).rejects.toThrow('素材不存在')
    })

    it('素材摘要真实调用成功时记录 material 目标日志', async () => {
      prisma.material.findUnique.mockResolvedValue({
        id: 'mat-1',
        title: '素材标题',
        body: '素材正文内容',
        description: null,
      })
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm-sum',
          protocol: 'openai_compatible',
          modelId: 'summary-model',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-summary-log-abcdefgh'),
          purposes: ['summarize'],
        },
      ])
      prisma.generationTrace.create.mockResolvedValue({ id: 'trace-sum' })
      prisma.material.update.mockResolvedValue({})
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify({ choices: [{ message: { content: '简洁摘要内容' } }] }),
      } as never)

      await service.summarizeMaterial('mat-1')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'summarize',
          result: OperationResult.Success,
          targetType: 'material',
          targetId: 'mat-1',
          targetTitle: '素材标题',
        }),
      )
    })

    it('素材摘要无可用模型时记录 partial_success 降级日志', async () => {
      prisma.material.findUnique.mockResolvedValue({
        id: 'mat-1',
        title: '素材标题',
        body: '素材正文内容',
        description: null,
      })
      prisma.modelConfig.findMany.mockResolvedValue([])
      prisma.generationTrace.create.mockResolvedValue({ id: 'trace-sum' })
      prisma.material.update.mockResolvedValue({})

      await service.summarizeMaterial('mat-1')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'summarize',
          result: OperationResult.PartialSuccess,
          targetType: 'material',
          targetId: 'mat-1',
          detail: expect.objectContaining({ degraded: true }),
        }),
      )
      expect(fetchSpy).not.toHaveBeenCalled()
    })
  })

  describe('recommendOpportunities 角度推荐', () => {
    it('parses structured JSON recommendations with multiple hotspot ids', async () => {
      const realModel = {
        id: 'm-rec-real',
        protocol: 'openai_compatible',
        modelId: 'gpt-rec',
        baseUrl: 'https://x.com',
        apiKeyEncrypted: crypto.encrypt('sk-real-rec-key-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      fetchSpy.mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  items: [
                    {
                      title: 'Claude Code 和前端工作流怎么变',
                      angle: '给新手开发者的可执行实验',
                      reason: '两个热点共同指向 AI 编程工作流变化',
                      score: 88,
                      hotspots: [
                        { id: 'h1', role: 'primary', relevanceScore: 95 },
                        { id: 'h2', role: 'context', relevanceScore: 76 },
                      ],
                    },
                  ],
                }),
              },
            },
          ],
        }),
      } as never)

      const result = await service.recommendStructuredOpportunities({
        strategy: { id: 's1', name: 'AI 开发者热点行动指南', angles: '开发者影响' },
        hotspots: [
          { id: 'h1', title: 'Claude Code 发布新能力', heatScore: 90 },
          { id: 'h2', title: '前端团队开始用 AI 代理', heatScore: 80 },
        ],
        limit: 3,
      })

      expect(result.degraded).toBe(false)
      expect(result.items[0].hotspots.map((item) => item.hotspotId)).toEqual([
        'h1',
        'h2',
      ])
    })

    it('parses anthropic responses where thinking content appears before text content', async () => {
      const realModel = {
        id: 'm-rec-real',
        protocol: 'anthropic',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.deepseek.com/anthropic',
        apiKeyEncrypted: crypto.encrypt('sk-real-rec-key-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      fetchSpy.mockResolvedValue({
        ok: true,
        json: async () => ({
          content: [
            { type: 'thinking', thinking: 'need produce JSON' },
            {
              type: 'text',
              text: JSON.stringify({
                items: [
                  {
                    title: 'Cursor 转 Codex 后怎么选',
                    angle: '从前端工作流做对比实验',
                    reason: '热点直接关联 AI 编程工具迁移',
                    score: 90,
                    hotspots: [{ id: 'h1', role: 'primary', relevanceScore: 95 }],
                  },
                ],
              }),
            },
          ],
        }),
      } as never)

      const result = await service.recommendStructuredOpportunities({
        strategy: { id: 's1', name: 'AI 开发者热点行动指南', angles: '前端工作流' },
        hotspots: [{ id: 'h1', title: 'Cursor 转 Codex 大半个月', heatScore: 90 }],
        limit: 1,
      })

      expect(result.degraded).toBe(false)
      expect(result.items[0].title).toBe('Cursor 转 Codex 后怎么选')
    })

    it('anthropic 响应仅含 thinking 无 text 时抛出明确错误（提示 max_tokens 不足），而非「模型返回为空」', async () => {
      const realModel = {
        id: 'm-rec-thinking-only',
        protocol: 'anthropic',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.deepseek.com/anthropic',
        apiKeyEncrypted: crypto.encrypt('sk-real-thinking-only-key-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      // 思考模型 max_tokens 预算耗尽：只返回 thinking 块，无 text 块（线上 2452bc95 日志同款）
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          content: [
            {
              type: 'thinking',
              thinking: 'need produce JSON but ran out of budget',
              signature: 'sig',
            },
          ],
        }),
      } as never)

      await expect(
        service.recommendStructuredOpportunities({
          strategy: { id: 's1', name: 'AI 开发者热点行动指南', angles: '前端工作流' },
          hotspots: [{ id: 'h1', title: 'Cursor 转 Codex 大半个月', heatScore: 90 }],
          limit: 1,
        }),
      ).rejects.toThrow('仅返回思考内容')
    })

    it('推荐调用为思考模型预留足够 max_tokens，避免思考耗尽无最终答案', async () => {
      const realModel = {
        id: 'm-rec-budget',
        protocol: 'anthropic',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.deepseek.com/anthropic',
        apiKeyEncrypted: crypto.encrypt('sk-real-budget-key-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({
            choices: [{ message: { content: '测试标题 | 测试角度 | 推荐理由' } }],
          }),
        } as never
      })

      await service.recommendOpportunities({
        strategy: null,
        hotspots: [{ id: 'h1', title: 't', heatScore: 10 }],
      })
      expect(bodies[0]).toContain('"max_tokens":4000')
    })

    it('DeepSeek V4 Flash anthropic 模型忽略大小写和首尾空格并关闭思考模式', async () => {
      const realModel = {
        id: 'm-rec-ds',
        protocol: 'anthropic',
        modelId: ' DeepSeek-V4-Flash ',
        baseUrl: 'https://api.deepseek.com/anthropic',
        apiKeyEncrypted: crypto.encrypt('sk-real-ds-key-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({
            choices: [{ message: { content: '测试标题 | 测试角度 | 推荐理由' } }],
          }),
        } as never
      })

      await service.recommendOpportunities({
        strategy: null,
        hotspots: [{ id: 'h1', title: 't', heatScore: 10 }],
      })
      const body = JSON.parse(bodies[0]) as {
        reasoning?: unknown
        thinking?: unknown
      }
      expect(body.thinking).toEqual({ type: 'disabled' })
      expect(body.reasoning).toBeUndefined()
    })

    it('DeepSeek V4 Flash openai 模型通过 thinking.type=disabled 关闭思考模式', async () => {
      const realModel = {
        id: 'm-rec-ds-openai',
        protocol: ModelProtocol.OpenaiCompatible,
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.deepseek.com',
        apiKeyEncrypted: crypto.encrypt('sk-real-ds-key-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({
            choices: [{ message: { content: '测试标题 | 测试角度 | 推荐理由' } }],
          }),
        } as never
      })

      await service.recommendOpportunities({
        strategy: null,
        hotspots: [{ id: 'h1', title: 't', heatScore: 10 }],
      })
      const body = JSON.parse(bodies[0]) as { thinking?: unknown }
      expect(body.thinking).toEqual({ type: 'disabled' })
    })

    it('DeepSeek V4 Flash custom HTTP 模型不附加未约定的思考参数', async () => {
      const realModel = {
        id: 'm-rec-ds-custom',
        protocol: ModelProtocol.CustomHttp,
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://example.com',
        apiKeyEncrypted: crypto.encrypt('sk-real-ds-key-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({
            choices: [{ message: { content: '测试标题 | 测试角度 | 推荐理由' } }],
          }),
        } as never
      })

      await service.recommendOpportunities({
        strategy: null,
        hotspots: [{ id: 'h1', title: 't', heatScore: 10 }],
      })
      const body = JSON.parse(bodies[0]) as { thinking?: unknown }
      expect(body.thinking).toBeUndefined()
    })

    it('其他 DeepSeek anthropic 模型不附加 reasoning 参数', async () => {
      const realModel = {
        id: 'm-rec-ds-pro',
        protocol: 'anthropic',
        modelId: 'deepseek-v4-pro',
        baseUrl: 'https://api.deepseek.com/anthropic',
        apiKeyEncrypted: crypto.encrypt('sk-real-ds-key-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({
            choices: [{ message: { content: '测试标题 | 测试角度 | 推荐理由' } }],
          }),
        } as never
      })

      await service.recommendOpportunities({
        strategy: null,
        hotspots: [{ id: 'h1', title: 't', heatScore: 10 }],
      })
      const body = JSON.parse(bodies[0]) as { reasoning?: unknown }
      expect(body.reasoning).toBeUndefined()
    })

    it('非 DeepSeek anthropic 模型不附加 reasoning 参数', async () => {
      const realModel = {
        id: 'm-rec-glm',
        protocol: 'anthropic',
        modelId: 'glm-4.7-flash',
        baseUrl: 'https://api.deepseek.com/anthropic',
        apiKeyEncrypted: crypto.encrypt('sk-real-glm-key-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({
            choices: [{ message: { content: '测试标题 | 测试角度 | 推荐理由' } }],
          }),
        } as never
      })

      await service.recommendOpportunities({
        strategy: null,
        hotspots: [{ id: 'h1', title: 't', heatScore: 10 }],
      })
      const body = JSON.parse(bodies[0]) as { reasoning?: unknown }
      expect(body.reasoning).toBeUndefined()
    })

    it('推荐模型失败时不降级到通用模型，直接抛错', async () => {
      const recommendationModel = {
        id: 'm-rec-primary',
        protocol: 'anthropic',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.deepseek.com/anthropic',
        apiKeyEncrypted: crypto.encrypt('sk-real-rec-primary-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
        createdAt: new Date('2026-01-01'),
      }
      const generalModel = {
        id: 'm-general-fallback',
        protocol: 'openai_compatible',
        modelId: 'fallback-model',
        baseUrl: 'http://localhost:3333/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-general-fallback-abcdefghijklmnop'),
        purposes: ['general'],
        createdAt: new Date('2026-01-02'),
      }
      prisma.modelConfig.findMany.mockResolvedValue([recommendationModel, generalModel])
      fetchSpy.mockRejectedValue(new Error('模型调用失败: 529'))

      await expect(
        service.recommendStructuredOpportunities({
          strategy: { id: 's1', name: 'AI 开发者热点行动指南', angles: '开发者影响' },
          hotspots: [{ id: 'h1', title: '热点标题', heatScore: 90 }],
          limit: 1,
        }),
      ).rejects.toThrow('模型调用失败: 529')

      // 仅尝试推荐用途模型，不降级调用通用模型
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    })

    it('无 recommend_opportunities 用途模型时直接抛错，不降级 mock', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([])
      await expect(
        service.recommendOpportunities({
          strategy: null,
          hotspots: [{ id: 'h1', title: 't', heatScore: 10 }],
        }),
      ).rejects.toThrow('未配置可用的内容推荐模型')
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('仅有通用模型时也直接抛错，不跨用途降级', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm-general-only',
          protocol: 'openai_compatible',
          modelId: 'glm-4.7-flash',
          baseUrl: 'http://localhost:3333/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-general-only-abcdefghij'),
          purposes: ['general'],
        },
      ])
      await expect(
        service.recommendStructuredOpportunities({
          strategy: null,
          hotspots: [{ id: 'h1', title: 't', heatScore: 10 }],
          limit: 1,
        }),
      ).rejects.toThrow('未配置可用的内容推荐模型')
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('将完整推荐请求和响应写入操作日志并脱敏 API Key', async () => {
      const realModel = {
        id: 'm-rec-log',
        protocol: 'anthropic',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.example.com/anthropic',
        apiKeyEncrypted: crypto.encrypt('sk-real-secret-for-logging'),
        purposes: ['recommend_opportunities'],
      }
      const responseBody = JSON.stringify({
        content: [{ type: 'text', text: '{"items":[]}' }],
        request_id: 'req-log-test',
      })
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => responseBody,
      } as never)

      await service.recommendStructuredOpportunities({
        strategy: { id: 's1', name: '日志测试策略', angles: '完整请求内容' },
        hotspots: [{ id: 'h1', title: '日志测试热点', heatScore: 90 }],
        limit: 1,
      })

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorType: OperationActorType.Ai,
          module: 'ai',
          action: 'recommend_opportunities',
          result: OperationResult.Success,
          detail: expect.objectContaining({
            request: expect.objectContaining({
              requestContent: expect.stringContaining('完整请求内容'),
              payloadText: expect.stringContaining('完整请求内容'),
              headers: expect.objectContaining({ 'x-api-key': '[REDACTED]' }),
            }),
            response: expect.objectContaining({ bodyText: responseBody }),
          }),
        }),
      )
    })

    it('结构化推荐提示词包含完整策略和指定热点字段', async () => {
      const realModel = {
        id: 'm-rec-context',
        protocol: 'openai_compatible',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.example.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-rec-context-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      const requestBodies: string[] = []
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        requestBodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({
            choices: [{ message: { content: '{"items":[]}' } }],
          }),
        } as never
      })
      const hotspotWithExcludedFields = {
        id: 'h-context',
        title: 'Cursor 发布新版本',
        keyword: 'Cursor',
        keywords: ['Cursor', 'AI 编程'],
        summary: '新版本调整了代理工作流。',
        sourceText: '掘金',
        sourceUrl: 'https://must-not-appear.example/article',
        content: '正文绝不能进入推荐提示词',
        heatScore: 92,
        collectedAt: '2026-08-18T08:00:00.000Z',
      }

      await service.recommendStructuredOpportunities({
        strategy: {
          id: 's-context',
          name: 'AI 开发者热点行动指南',
          industry: '软件与互联网',
          description: '帮助开发者判断 AI 工具价值',
          audience: '前端开发新手',
          businessGoal: '建立专业影响力',
          painPoints: '工具更新快，缺少验证方法',
          angles: '开发者影响 / 可执行实验',
          tone: '专业、清晰、可执行',
          includeKeywords: ['Codex', 'AI 代理'],
          excludeKeywords: ['国际政治'],
          relevanceMode: 'standard',
        },
        hotspots: [hotspotWithExcludedFields],
        limit: 5,
      })

      const body = JSON.parse(requestBodies[0]) as {
        messages: Array<{ content: string }>
      }
      const prompt = body.messages[0].content
      expect(prompt).toContain('策略名称：AI 开发者热点行动指南')
      expect(prompt).toContain('行业：软件与互联网')
      expect(prompt).toContain('策略说明：帮助开发者判断 AI 工具价值')
      expect(prompt).toContain('目标受众：前端开发新手')
      expect(prompt).toContain('业务目标：建立专业影响力')
      expect(prompt).toContain('受众痛点：工具更新快，缺少验证方法')
      expect(prompt).toContain('建议角度：开发者影响 / 可执行实验')
      expect(prompt).toContain('表达语气：专业、清晰、可执行')
      expect(prompt).toContain('包含关键词：Codex、AI 代理')
      expect(prompt).toContain('排除关键词：国际政治')
      expect(prompt).toContain('相关性模式：standard')
      expect(prompt).toContain('ID：h-context')
      expect(prompt).toContain('标题：Cursor 发布新版本')
      expect(prompt).toContain('主关键词：Cursor')
      expect(prompt).toContain('关键词：Cursor、AI 编程')
      expect(prompt).toContain('摘要：新版本调整了代理工作流。')
      expect(prompt).toContain('来源：掘金')
      expect(prompt).toContain('热度：92')
      expect(prompt).toContain('采集时间：2026-08-18T08:00:00.000Z')
      expect(prompt).not.toContain('must-not-appear.example')
      expect(prompt).not.toContain('正文绝不能进入推荐提示词')
    })

    it('结构化推荐提示词要求重新创作标题而非复用热点标题', async () => {
      const realModel = {
        id: 'm-rec-title-rule',
        protocol: 'openai_compatible',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.example.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-rec-title-rule-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      let requestBody = ''
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        requestBody = String(init?.body ?? '')
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({
            choices: [{ message: { content: '{"items":[]}' } }],
          }),
        } as never
      })

      await service.recommendStructuredOpportunities({
        strategy: { name: 'AI 开发者策略', audience: '开发新手' },
        hotspots: [{ id: 'h-title', title: '某热点原文标题' }],
        limit: 5,
      })

      const body = JSON.parse(requestBody) as { messages: Array<{ content: string }> }
      const prompt = body.messages[0].content
      expect(prompt).toContain('不得逐字复用任一热点标题')
      expect(prompt).toContain('不得只在热点标题前后添加')
      expect(prompt).toContain('目标受众')
      expect(prompt).toContain('独特切入点')
      expect(prompt).toContain('每个角度关联 1-3 个热点')
      expect(prompt).toContain('只能使用给定热点 ID')
      expect(prompt).toContain('只输出 JSON')
    })

    it('结构化推荐最多向模型提供 50 条热点', async () => {
      const realModel = {
        id: 'm-rec-hotspot-limit',
        protocol: 'openai_compatible',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.example.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-rec-hotspot-limit-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      let requestBody = ''
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        requestBody = String(init?.body ?? '')
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({
            choices: [{ message: { content: '{"items":[]}' } }],
          }),
        } as never
      })

      await service.recommendStructuredOpportunities({
        strategy: null,
        hotspots: Array.from({ length: 51 }, (_, index) => ({
          id: `hotspot-${index + 1}`,
          title: `热点标题 ${index + 1}`,
        })),
        limit: 5,
      })

      const body = JSON.parse(requestBody) as { messages: Array<{ content: string }> }
      const prompt = body.messages[0].content
      expect(prompt).toContain('ID：hotspot-50')
      expect(prompt).not.toContain('ID：hotspot-51')
    })

    it('结构化推荐将热点摘要限制为 1000 个字符', async () => {
      const realModel = {
        id: 'm-rec-summary-limit',
        protocol: 'openai_compatible',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.example.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-rec-summary-limit-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      let requestBody = ''
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        requestBody = String(init?.body ?? '')
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({
            choices: [{ message: { content: '{"items":[]}' } }],
          }),
        } as never
      })

      await service.recommendStructuredOpportunities({
        strategy: null,
        hotspots: [{
          id: 'h-long-summary',
          title: '长摘要热点',
          summary: '摘'.repeat(1001),
        }],
        limit: 1,
      })

      const body = JSON.parse(requestBody) as { messages: Array<{ content: string }> }
      const prompt = body.messages[0].content
      expect(prompt).toContain(`${'摘'.repeat(1000)}…`)
      expect(prompt).not.toContain('摘'.repeat(1001))
    })

    it('529 失败时将完整错误响应写入操作日志并抛错', async () => {
      const realModel = {
        id: 'm-rec-529',
        protocol: 'openai_compatible',
        modelId: 'gpt-rec',
        baseUrl: 'https://api.example.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-secret-for-529-log'),
        purposes: ['recommend_opportunities'],
      }
      const responseBody = JSON.stringify({ error: { message: 'overloaded', type: 'overloaded_error' } })
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      fetchSpy.mockResolvedValue({
        ok: false,
        status: 529,
        statusText: 'Overloaded',
        text: async () => responseBody,
      } as never)

      await expect(
        service.recommendStructuredOpportunities({
          strategy: { name: '失败日志策略' },
          hotspots: [{ id: 'h1', title: '失败日志热点', heatScore: 90 }],
          limit: 1,
        }),
      ).rejects.toThrow('模型调用失败: 529')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          result: OperationResult.Failed,
          errorCode: 'HTTP_529',
          errorMessage: '模型调用失败: 529',
          detail: expect.objectContaining({
            response: expect.objectContaining({ bodyText: responseBody, status: 529 }),
          }),
        }),
      )
    })

    it('rejects structured recommendations that reference unknown hotspot ids', async () => {
      await expect(
        service.parseStructuredRecommendationsForTest(
          JSON.stringify({
            items: [
              {
                title: '未知热点',
                angle: '不该通过',
                score: 80,
                hotspots: [{ id: 'missing', role: 'primary', relevanceScore: 80 }],
              },
            ],
          }),
          [{ id: 'h1', title: '已有热点' }],
        ),
      ).rejects.toThrow('unknown hotspot id')
    })

    it('仅推荐用途模型有测试 key（非真实 key）时直接抛错，不 mock', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([{
        id: 'm-rec',
        protocol: 'openai_compatible',
        modelId: 'gpt-rec',
        baseUrl: 'https://x.com',
        apiKeyEncrypted: crypto.encrypt('sk-test-rec-key'),
        purposes: ['recommend_opportunities'],
      }])
      await expect(
        service.recommendOpportunities({
          strategy: { name: 'AI 办公', angles: '趋势解读 / 实操方法' },
          hotspots: [{ id: 'h1', title: '某热点', heatScore: 90 }],
        }),
      ).rejects.toThrow('未配置可用的内容推荐模型')
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('按 recommend_opportunities 用途路由真实模型', async () => {
      const recModel = {
        id: 'm-rec',
        protocol: 'openai_compatible',
        modelId: 'gpt-rec',
        baseUrl: 'https://x.com',
        apiKeyEncrypted: crypto.encrypt('sk-real-rec-key-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([recModel])
      fetchSpy.mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: '测试标题 | 测试角度 | 推荐理由',
              },
            },
          ],
        }),
      } as never)
      const suggestions = await service.recommendOpportunities({
        strategy: null,
        hotspots: [{ id: 'h1', title: 't', heatScore: 10 }],
      })
      expect(prisma.modelConfig.findMany).toHaveBeenCalledWith({
        where: { status: 'active' },
      })
      expect(fetchSpy).toHaveBeenCalledTimes(1)
      expect(suggestions).toHaveLength(1)
      expect(suggestions[0].angle).toBe('测试角度')
    })

    it('首页行式推荐入口复用完整上下文和新标题规则', async () => {
      const recModel = {
        id: 'm-rec-dashboard-context',
        protocol: 'openai_compatible',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.example.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-rec-dashboard-context-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([recModel])
      prisma.contentStrategy.findFirst.mockResolvedValue({
        id: 's-dashboard',
        name: 'AI 工具策略',
        industry: '软件与互联网',
        description: '筛选真正有用的工具变化',
        audience: '开发者',
        businessGoal: '建立专业影响力',
        painPoints: '难以判断工具价值',
        angles: '低成本实验',
        tone: '专业、直接',
        includeKeywords: ['Codex'],
        excludeKeywords: ['娱乐'],
        relevanceMode: 'strict',
      })
      prisma.hotspot.findMany.mockResolvedValue([{
        id: 'h-dashboard',
        title: 'Codex 发布新功能',
        keyword: 'Codex',
        keywords: ['Codex', 'AI 编程'],
        summary: '新功能改变了任务委派流程。',
        sourceText: '36氪',
        sourceUrl: 'https://must-not-appear.example/dashboard',
        content: '行式推荐也不能获得正文',
        heatScore: 95,
        collectedAt: '2026-08-18T09:00:00.000Z',
      }])
      let requestBody = ''
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        requestBody = String(init?.body ?? '')
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({
            choices: [{ message: { content: '新选题标题 | 实验角度 | 推荐理由' } }],
          }),
        } as never
      })

      await service.recommendOpportunitiesForDashboard({ limit: 1 })

      expect(prisma.hotspot.findMany).toHaveBeenCalledWith({
        where: { status: 'active' },
        orderBy: { heatScore: 'desc' },
        take: 50,
      })
      const body = JSON.parse(requestBody) as { messages: Array<{ content: string }> }
      const prompt = body.messages[0].content
      expect(prompt).toContain('行业：软件与互联网')
      expect(prompt).toContain('策略说明：筛选真正有用的工具变化')
      expect(prompt).toContain('摘要：新功能改变了任务委派流程。')
      expect(prompt).toContain('来源：36氪')
      expect(prompt).toContain('不得逐字复用任一热点标题')
      expect(prompt).not.toContain('must-not-appear.example')
      expect(prompt).not.toContain('行式推荐也不能获得正文')
    })

    it('行式推荐读取更多热点时仍按请求 limit 限制返回条数', async () => {
      const recModel = {
        id: 'm-rec-line-limit',
        protocol: 'openai_compatible',
        modelId: 'deepseek-v4-flash',
        baseUrl: 'https://api.example.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-rec-line-limit-abcdefghijklmnop'),
        purposes: ['recommend_opportunities'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([recModel])
      fetchSpy.mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{
            message: {
              content: [
                '标题一 | 角度一 | 理由一',
                '标题二 | 角度二 | 理由二',
              ].join('\n'),
            },
          }],
        }),
      } as never)

      const suggestions = await service.recommendOpportunities({
        strategy: null,
        hotspots: [
          { id: 'h1', title: '热点一' },
          { id: 'h2', title: '热点二' },
        ],
        limit: 1,
      })

      expect(suggestions).toHaveLength(1)
      expect(suggestions[0].title).toBe('标题一')
    })
  })

  describe('enrichHotspot 热点富化', () => {
    it('已有摘要且关键词充足时直接返回，不写库不调模型', async () => {
      prisma.hotspot.findUnique.mockResolvedValue({
        id: 'h1',
        title: '某热点标题',
        summary: '真实摘要',
        keywords: ['标签A', '标签B'],
        content: null,
      })
      const result = await service.enrichHotspot('h1')
      expect(result).toEqual({ summary: '真实摘要', keywords: ['标签A', '标签B'] })
      expect(prisma.hotspot.update).not.toHaveBeenCalled()
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('测试 key 走 mock：基于标题生成关键词并写回，保留已有摘要', async () => {
      prisma.hotspot.findUnique.mockResolvedValue({
        id: 'h2',
        title: 'AI 写作工具实测，从选题到成稿',
        summary: '少数派真实摘要',
        keywords: [],
        content: null,
      })
      prisma.modelConfig.findMany.mockResolvedValue([{
        id: 'm-sum',
        protocol: 'openai_compatible',
        modelId: 'gpt-sum',
        baseUrl: 'https://x.com',
        apiKeyEncrypted: crypto.encrypt('sk-test-summary-key'),
        purposes: ['summarize'],
      }])
      prisma.generationTrace.create.mockResolvedValue({ id: 'trace-h' })
      prisma.hotspot.update.mockResolvedValue({})

      const result = await service.enrichHotspot('h2')
      // 保留已有真实摘要
      expect(result.summary).toBe('少数派真实摘要')
      expect(result.keywords.length).toBeGreaterThan(0)
      expect(prisma.hotspot.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'h2' },
          data: expect.objectContaining({
            keywords: expect.any(Array),
          }),
        }),
      )
      // 已有摘要不覆盖
      expect(prisma.hotspot.update.mock.calls[0][0].data.summary).toBeUndefined()
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('热点不存在抛 NotFound', async () => {
      prisma.hotspot.findUnique.mockResolvedValue(null)
      await expect(service.enrichHotspot('nope')).rejects.toThrow('热点不存在')
    })

    it('热点补全真实调用成功时记录 hotspot 目标日志', async () => {
      prisma.hotspot.findUnique.mockResolvedValue({
        id: 'h1',
        title: '热点标题',
        summary: null,
        keywords: [],
        content: '热点正文内容',
      })
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm-enrich',
          protocol: 'openai_compatible',
          modelId: 'enrich-model',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-enrich-log-abcdefgh'),
          purposes: ['summarize'],
        },
      ])
      prisma.hotspot.update.mockResolvedValue({})
      prisma.generationTrace.create.mockResolvedValue({ id: 'trace-h' })
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify({
            choices: [{ message: { content: '摘要：一句话摘要\n关键词：A、B' } }],
          }),
      } as never)

      await service.enrichHotspot('h1')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'enrich_hotspot',
          result: OperationResult.Success,
          targetType: 'hotspot',
          targetId: 'h1',
          targetTitle: '热点标题',
        }),
      )
    })

    it('热点补全无可用模型时记录 partial_success 降级日志', async () => {
      prisma.hotspot.findUnique.mockResolvedValue({
        id: 'h1',
        title: '热点标题',
        summary: null,
        keywords: [],
        content: '热点正文内容',
      })
      prisma.modelConfig.findMany.mockResolvedValue([])
      prisma.hotspot.update.mockResolvedValue({})
      prisma.generationTrace.create.mockResolvedValue({ id: 'trace-h' })

      await service.enrichHotspot('h1')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'enrich_hotspot',
          result: OperationResult.PartialSuccess,
          targetType: 'hotspot',
          targetId: 'h1',
          detail: expect.objectContaining({ degraded: true }),
        }),
      )
      expect(fetchSpy).not.toHaveBeenCalled()
    })
  })
})
