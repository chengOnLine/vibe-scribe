import { OperationActorType } from '@vibe-scribe/shared'
import { HeatRefreshTask } from './heat-refresh.task'

describe('HeatRefreshTask', () => {
  const hotspots = { collect: jest.fn() }
  let task: HeatRefreshTask

  beforeEach(() => {
    hotspots.collect.mockReset()
    task = new HeatRefreshTask(hotspots as never)
  })

  it('以 skipEnrich 模式调用 collect（定时刷新不跑 AI 富化）', async () => {
    hotspots.collect.mockResolvedValue({ collectedCount: 3, skippedCount: 10 })

    const result = await task.run()

    expect(hotspots.collect).toHaveBeenCalledWith(
      {},
      { skipEnrich: true, actorType: OperationActorType.ScheduledTask },
    )
    expect(result.ok).toBe(true)
    expect(result.detail).toContain('新增 3')
    expect(result.detail).toContain('已存在 10')
  })

  it('collect 失败时抛错（由调度层记录 failed 运行历史）', async () => {
    hotspots.collect.mockRejectedValue(new Error('信源采集失败'))

    await expect(task.run()).rejects.toThrow('信源采集失败')
  })
})
