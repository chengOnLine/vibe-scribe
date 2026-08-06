import { Test, TestingModule } from '@nestjs/testing'
import { ConfigService } from '@nestjs/config'
import { AIService } from './ai.service'
import { PrismaService } from '../../prisma/prisma.service'
import { CryptoService } from '../../security/crypto.service'

function createMockPrisma() {
  return {
    modelConfig: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
  }
}

function createCrypto() {
  const config = { get: () => 'test-key' } as unknown as { get(): string }
  return new CryptoService(config as never)
}

describe('AIService 模型调用与 mock 降级', () => {
  let service: AIService
  let prisma: ReturnType<typeof createMockPrisma>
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
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AIService,
        { provide: PrismaService, useValue: createMockPrisma() },
        { provide: CryptoService, useValue: crypto },
        { provide: ConfigService, useValue: { get: () => 'test-key' } },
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
    prisma.modelConfig.findFirst.mockResolvedValue(testModel)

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
    prisma.modelConfig.findFirst.mockResolvedValue(realModel)
    fetchSpy.mockRejectedValue(new Error('network down'))

    const result = await service.generateArticle(ctx)

    expect(fetchSpy).toHaveBeenCalled()
    expect(result.body).toContain('AI 生成的正文') // 降级 mock
  })

  it('无可用模型时直接走 mock', async () => {
    prisma.modelConfig.findFirst.mockResolvedValue(null)
    const result = await service.generateArticle(ctx)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(result.modelConfigId).toBeNull()
  })

  it('按用途路由：优先初稿生成/通用模型，而非任意启用模型', async () => {
    const draftModel = {
      id: 'm-draft',
      protocol: 'openai_compatible',
      name: '初稿模型',
      modelId: 'gpt-draft',
      baseUrl: 'https://api.test.com/v1',
      apiKeyEncrypted: crypto.encrypt('sk-test-draft-key'),
      purpose: 'generate_draft',
    }
    const otherModel = {
      id: 'm-check',
      protocol: 'openai_compatible',
      name: '检查模型',
      modelId: 'gpt-check',
      baseUrl: 'https://api.test.com/v1',
      apiKeyEncrypted: crypto.encrypt('sk-test-check-key'),
      purpose: 'check_quality',
    }
    prisma.modelConfig.findFirst
      .mockResolvedValueOnce(draftModel) // 第一次按用途筛选命中
      .mockResolvedValueOnce(otherModel)

    const result = await service.generateArticle(ctx)
    // 应优先使用 generate_draft 模型
    expect(prisma.modelConfig.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          purpose: { in: ['generate_draft', 'general'] },
        }),
      }),
    )
    expect(result.modelConfigId).toBe('m-draft')
  })

  it('空标题时用素材标题兜底', async () => {
    prisma.modelConfig.findFirst.mockResolvedValue(null)
    const result = await service.generateArticle(ctx)
    expect(result.title).toBe('素材A的创作灵感')
  })
})
