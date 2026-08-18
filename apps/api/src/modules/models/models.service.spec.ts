import { Test, TestingModule } from '@nestjs/testing'
import { NotFoundException } from '@nestjs/common'
import { ModelsService } from './models.service'
import { PrismaService } from '../../prisma/prisma.service'
import { CryptoService } from '../../security/crypto.service'
import { OperationLogsService } from '../operation-logs/operation-logs.service'

const modelRecord = {
  id: 'model-1',
  protocol: 'openai_compatible',
  name: 'GPT 写作主模型',
  modelId: 'gpt-4o-mini',
  baseUrl: 'https://api.openai.com/v1',
  apiKeyEncrypted: 'encrypted-super-secret',
  status: 'active',
  purpose: null,
  description: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

function createMockPrisma() {
  return {
    modelConfig: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
  }
}

function createCrypto() {
  const config = { get: () => 'test-key' } as unknown as { get(): string }
  return new CryptoService(config as never)
}

describe('ModelsService', () => {
  let service: ModelsService
  let prisma: ReturnType<typeof createMockPrisma>
  let operationLogs: { record: jest.Mock }
  const crypto = createCrypto()

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ModelsService,
        { provide: PrismaService, useValue: createMockPrisma() },
        { provide: CryptoService, useValue: crypto },
        { provide: OperationLogsService, useValue: { record: jest.fn() } },
      ],
    }).compile()

    service = module.get<ModelsService>(ModelsService)
    prisma = module.get(PrismaService)
    operationLogs = module.get(OperationLogsService)
  })

  it('create 加密存储 API Key，返回脱敏结果且不含明文', async () => {
    prisma.modelConfig.create.mockImplementation(({ data }) => ({
      ...modelRecord,
      apiKeyEncrypted: data.apiKeyEncrypted,
    }))
    const result = await service.create({
      protocol: 'openai_compatible',
      name: 'GPT',
      modelId: 'gpt-4o-mini',
      baseUrl: 'https://x.com',
      apiKey: 'sk-plain-secret-123456789',
    })
    expect(prisma.modelConfig.create).toHaveBeenCalled()
    const createCall = prisma.modelConfig.create.mock.calls[0][0].data
    expect(createCall.apiKeyEncrypted).not.toContain('sk-plain-secret')
    expect(result.apiKeyMasked).toBeTruthy()
    expect(JSON.stringify(result)).not.toContain('sk-plain-secret')
    expect((result as Record<string, unknown>).apiKeyEncrypted).toBeUndefined()
  })

  it('findPage 每项只返回 apiKeyMasked', async () => {
    prisma.modelConfig.findMany.mockResolvedValue([modelRecord])
    prisma.modelConfig.count.mockResolvedValue(1)
    const result = await service.findPage({ page: 1, pageSize: 10 })
    const item = result.items[0] as Record<string, unknown>
    expect(item.apiKeyMasked).toBeTruthy()
    expect(item.apiKeyEncrypted).toBeUndefined()
  })

  it('update 不传 apiKey 时保留原密文', async () => {
    prisma.modelConfig.findUnique.mockResolvedValue(modelRecord)
    prisma.modelConfig.update.mockImplementation(({ data }) => ({
      ...modelRecord,
      ...data,
      apiKeyEncrypted: data.apiKeyEncrypted ?? modelRecord.apiKeyEncrypted,
    }))
    const result = await service.update('model-1', { name: '新名称' })
    const updateCall = prisma.modelConfig.update.mock.calls[0][0].data
    expect(updateCall.apiKeyEncrypted).toBeUndefined()
    expect(prisma.modelConfig.update.mock.calls[0][0].data).not.toHaveProperty('apiKeyEncrypted')
    expect(result.apiKeyMasked).toBeTruthy()
  })

  it('update 传新 apiKey 时重新加密', async () => {
    prisma.modelConfig.findUnique.mockResolvedValue(modelRecord)
    prisma.modelConfig.update.mockImplementation(({ data }) => ({
      ...modelRecord,
      apiKeyEncrypted: data.apiKeyEncrypted ?? modelRecord.apiKeyEncrypted,
    }))
    await service.update('model-1', { apiKey: 'new-secret-key-xyz' })
    const encrypted = prisma.modelConfig.update.mock.calls[0][0].data.apiKeyEncrypted
    expect(encrypted).not.toContain('new-secret-key-xyz')
  })

  it('create 传 maxTokens 时写入该值', async () => {
    prisma.modelConfig.create.mockImplementation(({ data }) => ({
      ...modelRecord,
      ...data,
      apiKeyEncrypted: data.apiKeyEncrypted,
    }))
    await service.create({
      protocol: 'openai_compatible',
      name: 'GPT',
      modelId: 'gpt-4o-mini',
      baseUrl: 'https://x.com',
      apiKey: 'sk-plain-secret-123456789',
      maxTokens: 8192,
    })
    const createCall = prisma.modelConfig.create.mock.calls[0][0].data
    expect(createCall.maxTokens).toBe(8192)
  })

  it('create 不传 maxTokens 时为 null', async () => {
    prisma.modelConfig.create.mockImplementation(({ data }) => ({
      ...modelRecord,
      ...data,
      apiKeyEncrypted: data.apiKeyEncrypted,
    }))
    await service.create({
      protocol: 'openai_compatible',
      name: 'GPT',
      modelId: 'gpt-4o-mini',
      baseUrl: 'https://x.com',
      apiKey: 'sk-plain-secret-123456789',
    })
    const createCall = prisma.modelConfig.create.mock.calls[0][0].data
    expect(createCall.maxTokens).toBeNull()
  })

  it('update 传 maxTokens 时写入该值', async () => {
    prisma.modelConfig.findUnique.mockResolvedValue(modelRecord)
    prisma.modelConfig.update.mockImplementation(({ data }) => ({
      ...modelRecord,
      ...data,
      apiKeyEncrypted: data.apiKeyEncrypted ?? modelRecord.apiKeyEncrypted,
    }))
    await service.update('model-1', { maxTokens: 4096 })
    const updateCall = prisma.modelConfig.update.mock.calls[0][0].data
    expect(updateCall.maxTokens).toBe(4096)
  })

  it('findOne 不存在抛 NotFound', async () => {
    prisma.modelConfig.findUnique.mockResolvedValue(null)
    await expect(service.findOne('nope')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('create 记录操作日志且 detail 不含 API Key', async () => {
    prisma.modelConfig.create.mockImplementation(({ data }) => ({
      ...modelRecord,
      apiKeyEncrypted: data.apiKeyEncrypted,
    }))
    await service.create({
      protocol: 'openai_compatible',
      name: 'GPT',
      modelId: 'gpt-4o-mini',
      baseUrl: 'https://x.com',
      apiKey: 'sk-plain-secret-123456789',
    })
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorType: 'user',
        module: 'models',
        action: 'create',
        targetType: 'model_config',
        targetId: 'model-1',
        summary: '创建模型配置：GPT 写作主模型',
      }),
    )
    const arg = operationLogs.record.mock.calls[0][0]
    expect(arg.detail).toEqual(
      expect.not.objectContaining({
        apiKey: expect.anything(),
        apiKeyEncrypted: expect.anything(),
      }),
    )
    expect(JSON.stringify(arg)).not.toContain('sk-plain-secret')
  })

  it('update 传新 apiKey 记录 keyChanged 且不含密钥', async () => {
    prisma.modelConfig.findUnique.mockResolvedValue(modelRecord)
    prisma.modelConfig.update.mockImplementation(({ data }) => ({
      ...modelRecord,
      apiKeyEncrypted: data.apiKeyEncrypted ?? modelRecord.apiKeyEncrypted,
    }))
    await service.update('model-1', { apiKey: 'new-secret-key-xyz' })
    const arg = operationLogs.record.mock.calls[0][0]
    expect(arg.detail).toEqual(expect.objectContaining({ keyChanged: true }))
    expect(JSON.stringify(arg)).not.toContain('new-secret-key-xyz')
    expect(JSON.stringify(arg)).not.toContain('apiKeyEncrypted')
  })

  it('setStatus 启用记录 enable 日志', async () => {
    prisma.modelConfig.findUnique.mockResolvedValue(modelRecord)
    prisma.modelConfig.update.mockResolvedValue({ ...modelRecord, status: 'active' })
    await service.setStatus('model-1', 'active')
    expect(operationLogs.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'enable',
        summary: '启用模型配置：GPT 写作主模型',
      }),
    )
  })

  describe('testConnection 真实连通性测试', () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch')

    afterEach(() => fetchSpy.mockReset())

    // 辅助：构造标准的成功 chat 响应
    const chatSuccessMock = {
      ok: true,
      status: 200,
      headers: new Map([['content-type', 'application/json']]),
      text: async () => '{"choices":[{"message":{"content":"Hi"}}],"object":"chat.completion"}',
    } as never

    it('测试占位 key：不发起请求，诚实返回失败', async () => {
      const testModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-test-placeholder'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(testModel)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(false)
      expect(result.message).toContain('测试占位 Key')
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    // ===== /models 直接命中 =====

    it('/models 返回 JSON + modelId 在列表中：直接成功', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'application/json']]),
        json: async () => ({ data: [{ id: 'gpt-4o-mini' }, { id: 'gpt-4o' }] }),
        text: async () => '{}',
      } as never)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(true)
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    })

    it('/models 返回 JSON + modelId 不在列表中：直接失败', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'application/json']]),
        json: async () => ({ data: [{ id: 'gpt-4o' }, { id: 'gpt-4-turbo' }] }),
        text: async () => '{}',
      } as never)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(false)
      expect(result.message).toContain('gpt-4o-mini')
      expect(result.message).toContain('不在可用列表中')
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    })

    // ===== /models 回退到 chat probe =====

    it('/models 非 JSON → chat probe 返回有效 completion：成功', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: new Map([['content-type', 'text/html']]),
          text: async () => '<!doctype html>',
        } as never)
        .mockResolvedValueOnce(chatSuccessMock)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(true)
      expect(result.message).toBe('连接成功')
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    })

    it('/models 非 JSON → chat probe 也返回 HTML：失败', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: new Map([['content-type', 'text/html']]),
          text: async () => '<!doctype html>',
        } as never)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: new Map([['content-type', 'text/html']]),
          text: async () => '<!doctype html>',
        } as never)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(false)
      expect(result.message).toContain('非 JSON')
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    })

    it('/models 401 → chat probe 也 401 + JSON：认证失败', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy
        .mockResolvedValueOnce({
          ok: false,
          status: 401,
          text: async () => 'Unauthorized',
        } as never)
        .mockResolvedValueOnce({
          ok: false,
          status: 401,
          headers: new Map([['content-type', 'application/json']]),
          text: async () => '{"error":{"message":"Invalid API key"}}',
        } as never)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(false)
      expect(result.message).toContain('认证失败')
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    })

    it('/models 空 data → chat probe 返回 model_not_found：失败', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: new Map([['content-type', 'application/json']]),
          json: async () => ({ data: [] }),
          text: async () => '{}',
        } as never)
        .mockResolvedValueOnce({
          ok: false,
          status: 404,
          headers: new Map([['content-type', 'application/json']]),
          text: async () => '{"error":{"message":"The model `gpt-4o-mini` does not exist"}}',
        } as never)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(false)
      expect(result.message).toContain('不存在')
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    })

    it('chat probe 返回中文"模型不存在"：失败', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      // /models 抛异常 → 回退
      fetchSpy
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          ok: false,
          status: 400,
          headers: new Map([['content-type', 'application/json']]),
          text: async () => '{"error":{"message":"模型不存在","type":"invalid_request_error"}}',
        } as never)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(false)
      expect(result.message).toContain('不存在')
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    })

    it('chat probe 返回 400 未匹配到已知安全模式：保守失败', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          ok: false,
          status: 400,
          headers: new Map([['content-type', 'application/json']]),
          text: async () => '{"error":{"message":"Invalid request","type":"invalid_request_error"}}',
        } as never)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(false)
      expect(result.message).toContain('400')
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    })

    it('chat probe 返回 429 速率限制：视为连通', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          ok: false,
          status: 429,
          headers: new Map([['content-type', 'application/json']]),
          text: async () => '{"error":{"message":"Rate limit exceeded"}}',
        } as never)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(true)
      expect(result.message).toContain('429')
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    })

    it('/models 请求异常 → chat probe 成功', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce(chatSuccessMock)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(true)
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    })

    it('testConnection 成功记录操作日志（恰好一次）', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Map([['content-type', 'application/json']]),
        json: async () => ({ data: [{ id: 'gpt-4o-mini' }] }),
        text: async () => '{}',
      } as never)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(true)
      expect(operationLogs.record).toHaveBeenCalledTimes(1)
      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          module: 'models',
          action: 'test_model_connection',
          result: 'success',
          summary: '测试模型连接：GPT 写作主模型',
          detail: expect.objectContaining({ latencyMs: expect.any(Number) }),
        }),
      )
    })
  })
})
