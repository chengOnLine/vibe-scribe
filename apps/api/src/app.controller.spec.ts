import { Test, TestingModule } from '@nestjs/testing'
import { AppController } from './app.controller'
import { PrismaService } from './prisma/prisma.service'

describe('AppController 健康检查', () => {
  let controller: AppController

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: PrismaService,
          useValue: {
            $queryRaw: jest.fn().mockResolvedValue([{ '1': 1 }]),
          },
        },
      ],
    }).compile()

    controller = module.get<AppController>(AppController)
  })

  it('数据库正常时返回 ok', async () => {
    const result = await controller.health()
    expect(result.status).toBe('ok')
    expect(result.db).toBe('ok')
  })

  it('数据库异常时返回 db=down 且不抛错', async () => {
    const module = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: PrismaService,
          useValue: {
            $queryRaw: jest.fn().mockRejectedValue(new Error('conn lost')),
          },
        },
      ],
    }).compile()
    const ctrl = module.get<AppController>(AppController)
    const result = await ctrl.health()
    expect(result.status).toBe('ok')
    expect(result.db).toBe('down')
  })
})
