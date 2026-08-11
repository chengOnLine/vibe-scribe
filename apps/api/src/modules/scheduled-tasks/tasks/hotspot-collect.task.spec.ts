import { OperationActorType } from '@vibe-scribe/shared'
import { HotspotCollectTask } from './hotspot-collect.task'
import { PrismaService } from '../../../prisma/prisma.service'
import { HotspotsService } from '../../hotspots/hotspots.service'

describe('HotspotCollectTask', () => {
  const prisma = { scheduledTaskConfig: { findUnique: jest.fn() } }
  const hotspots = { collect: jest.fn() }

  beforeEach(() => {
    prisma.scheduledTaskConfig.findUnique.mockReset()
    hotspots.collect.mockReset()
  })

  function makeTask() {
    return new HotspotCollectTask(
      prisma as unknown as PrismaService,
      hotspots as unknown as HotspotsService,
    )
  }

  it('无配置时采集全部启用信源，并落库实际参数', async () => {
    prisma.scheduledTaskConfig.findUnique.mockResolvedValue(null)
    hotspots.collect.mockResolvedValue({ collectedCount: 3, skippedCount: 5 })

    const result = await makeTask().run()

    expect(hotspots.collect).toHaveBeenCalledWith(
      { sourceIds: [], keyword: undefined },
      { skipEnrich: false, actorType: OperationActorType.ScheduledTask },
    )
    expect(result).toMatchObject({
      ok: true,
      detail: '采集新增 3 条，已存在 5 条重复',
      params: { sourceIds: [], keyword: undefined, skipEnrich: false },
    })
  })

  it('按配置参数采集（信源/关键词/跳过 AI）', async () => {
    prisma.scheduledTaskConfig.findUnique.mockResolvedValue({
      params: { sourceIds: ['s1', 's2'], keyword: 'AI', skipEnrich: true },
    })
    hotspots.collect.mockResolvedValue({ collectedCount: 1, skippedCount: 0 })

    const result = await makeTask().run()

    expect(hotspots.collect).toHaveBeenCalledWith(
      { sourceIds: ['s1', 's2'], keyword: 'AI' },
      { skipEnrich: true, actorType: OperationActorType.ScheduledTask },
    )
    expect(result.params).toEqual({ sourceIds: ['s1', 's2'], keyword: 'AI', skipEnrich: true })
  })

  it('空白关键词视为不过滤', async () => {
    prisma.scheduledTaskConfig.findUnique.mockResolvedValue({ params: { keyword: '   ' } })
    hotspots.collect.mockResolvedValue({ collectedCount: 0, skippedCount: 0 })

    await makeTask().run()

    expect(hotspots.collect).toHaveBeenCalledWith(
      { sourceIds: [], keyword: undefined },
      { skipEnrich: false, actorType: OperationActorType.ScheduledTask },
    )
  })
})
