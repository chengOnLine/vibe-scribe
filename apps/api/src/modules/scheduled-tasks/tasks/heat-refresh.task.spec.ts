import { BadRequestException } from '@nestjs/common'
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
      { sourceIds: [] },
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

  it('信源部分失败时返回 partial_success 并写入详情', async () => {
    hotspots.collect.mockResolvedValue({
      collectedCount: 1,
      skippedCount: 2,
      outcome: 'partial_success',
      failedSources: [{ id: 's2', name: '信源2', error: 'timeout' }],
    })

    const result = await task.run({ sourceIds: [] })

    expect(result.outcome).toBe('partial_success')
    expect(result.detail).toContain('1 个信源失败')
  })

  it('暴露信源配置并把选定信源传给采集服务', async () => {
    hotspots.collect.mockResolvedValue({ collectedCount: 1, skippedCount: 2 })

    expect(task.paramsMeta).toEqual([
      { key: 'sourceIds', label: '信源', type: 'multiSource' },
    ])
    expect(task.normalizeParams({ sourceIds: ['s1'] })).toEqual({ sourceIds: ['s1'] })

    const result = await task.run({ sourceIds: ['s1'] })
    expect(hotspots.collect).toHaveBeenCalledWith(
      { sourceIds: ['s1'] },
      { skipEnrich: true, actorType: OperationActorType.ScheduledTask },
    )
    expect(result.params).toEqual({ sourceIds: ['s1'] })
  })

  it('拒绝非字符串信源 ID', () => {
    expect(() => task.normalizeParams({ sourceIds: ['s1', 2] })).toThrow(
      BadRequestException,
    )
  })
})
