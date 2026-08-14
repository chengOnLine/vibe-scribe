import { BadRequestException } from '@nestjs/common'
import { OperationActorType } from '@vibe-scribe/shared'
import { HotspotsService } from '../../hotspots/hotspots.service'
import { HotspotCollectTask } from './hotspot-collect.task'

describe('HotspotCollectTask', () => {
  const hotspots = { collect: jest.fn() }
  let task: HotspotCollectTask

  beforeEach(() => {
    hotspots.collect.mockReset()
    task = new HotspotCollectTask(hotspots as unknown as HotspotsService)
  })

  it('无配置时采集全部启用信源，并返回实际参数', async () => {
    hotspots.collect.mockResolvedValue({ collectedCount: 3, skippedCount: 5 })
    const params = task.normalizeParams(null)

    const result = await task.run(params)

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

  it('归一化并使用信源、关键词和跳过 AI 参数', async () => {
    hotspots.collect.mockResolvedValue({ collectedCount: 1, skippedCount: 0 })
    const params = task.normalizeParams({
      sourceIds: ['s1', 's2'],
      keyword: ' AI ',
      skipEnrich: true,
    })

    expect(params).toEqual({
      sourceIds: ['s1', 's2'],
      keyword: 'AI',
      skipEnrich: true,
    })
    const result = await task.run(params)
    expect(hotspots.collect).toHaveBeenCalledWith(
      { sourceIds: ['s1', 's2'], keyword: 'AI' },
      { skipEnrich: true, actorType: OperationActorType.ScheduledTask },
    )
    expect(result.params).toEqual(params)
  })

  it('空白关键词视为不过滤', () => {
    expect(task.normalizeParams({ keyword: '   ' })).toEqual({
      sourceIds: [],
      keyword: undefined,
      skipEnrich: false,
    })
  })

  it('信源部分失败时返回 partial_success 并写入详情', async () => {
    hotspots.collect.mockResolvedValue({
      collectedCount: 1,
      skippedCount: 2,
      outcome: 'partial_success',
      failedSources: [{ id: 's2', name: '信源2', error: 'timeout' }],
    })

    const result = await task.run(task.normalizeParams(null))

    expect(result.outcome).toBe('partial_success')
    expect(result.detail).toContain('1 个信源失败')
  })

  it('拒绝非法参数类型', () => {
    expect(() => task.normalizeParams({ sourceIds: [1] })).toThrow(BadRequestException)
    expect(() => task.normalizeParams({ keyword: 1 })).toThrow(BadRequestException)
    expect(() => task.normalizeParams({ skipEnrich: 'yes' })).toThrow(
      BadRequestException,
    )
  })
})
