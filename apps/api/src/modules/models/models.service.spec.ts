import { Test, TestingModule } from '@nestjs/testing'
import { NotFoundException } from '@nestjs/common'
import { ModelsService } from './models.service'
import { PrismaService } from '../../prisma/prisma.service'
import { CryptoService } from '../../security/crypto.service'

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
  const crypto = createCrypto()

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ModelsService,
        { provide: PrismaService, useValue: createMockPrisma() },
        { provide: CryptoService, useValue: crypto },
      ],
    }).compile()

    service = module.get<ModelsService>(ModelsService)
    prisma = module.get(PrismaService)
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

  it('findOne 不存在抛 NotFound', async () => {
    prisma.modelConfig.findUnique.mockResolvedValue(null)
    await expect(service.findOne('nope')).rejects.toBeInstanceOf(NotFoundException)
  })

  describe('testConnection 真实连通性测试', () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch')

    afterEach(() => fetchSpy.mockReset())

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

    it('真实 key 且 API 200：返回成功与延迟', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy.mockResolvedValue({ ok: true, status: 200, text: async () => '{}' } as never)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(true)
      expect(result.latencyMs).toBeGreaterThanOrEqual(0)
      expect(fetchSpy).toHaveBeenCalled()
    })

    it('真实 key 但 HTTP 401：返回失败与状态码', async () => {
      const realModel = {
        ...modelRecord,
        apiKeyEncrypted: crypto.encrypt('sk-real-abcdef1234567890'),
      }
      prisma.modelConfig.findUnique.mockResolvedValue(realModel)
      fetchSpy.mockResolvedValue({ ok: false, status: 401, text: async () => 'Invalid key' } as never)
      const result = await service.testConnection('model-1')
      expect(result.success).toBe(false)
      expect(result.message).toContain('401')
    })
  })
})
