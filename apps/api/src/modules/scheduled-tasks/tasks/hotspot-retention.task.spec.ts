import { HotspotRetentionTask } from './hotspot-retention.task'

describe('HotspotRetentionTask', () => {
  const prisma = {
    material: { findMany: jest.fn() },
    hotspot: { deleteMany: jest.fn() },
  }
  let task: HotspotRetentionTask

  beforeEach(() => {
    jest.resetModules()
    prisma.material.findMany.mockReset()
    prisma.hotspot.deleteMany.mockReset()
    task = new HotspotRetentionTask(prisma as never)
  })

  it('删除超过保留期的热点，跳过被素材引用的（id.notIn 去重）', async () => {
    prisma.material.findMany.mockResolvedValue([
      { hotspotId: 'h1' },
      { hotspotId: null },
      { hotspotId: 'h2' },
      { hotspotId: 'h1' }, // 重复引用只计一次
    ])
    prisma.hotspot.deleteMany.mockResolvedValue({ count: 5 })

    const result = await task.run()

    expect(result.ok).toBe(true)
    expect(result.detail).toContain('删除 5 个')
    expect(result.detail).toContain('跳过 2 个被引用')
    const where = prisma.hotspot.deleteMany.mock.calls[0][0].where
    expect(where.createdAt.lt).toBeInstanceOf(Date)
    expect(where.id.notIn).toEqual(['h1', 'h2'])
  })

  it('无被引用热点时不加 notIn 条件（全量按时间清理）', async () => {
    prisma.material.findMany.mockResolvedValue([])
    prisma.hotspot.deleteMany.mockResolvedValue({ count: 0 })

    await task.run()

    const where = prisma.hotspot.deleteMany.mock.calls[0][0].where
    expect(where.id).toBeUndefined()
    expect(where.createdAt.lt).toBeInstanceOf(Date)
  })

  it('保留期默认 30 天（cutoff 约距今 30 天）', async () => {
    prisma.material.findMany.mockResolvedValue([])
    prisma.hotspot.deleteMany.mockResolvedValue({ count: 0 })

    await task.run()

    const cutoff = prisma.hotspot.deleteMany.mock.calls[0][0].where.createdAt.lt.getTime()
    const expected = Date.now() - 30 * 24 * 60 * 60 * 1000
    // 允许毫秒级偏差
    expect(Math.abs(cutoff - expected)).toBeLessThan(5000)
  })

  it('env HOTSPOT_RETENTION_DAYS 可覆盖保留期', async () => {
    const prev = process.env.HOTSPOT_RETENTION_DAYS
    process.env.HOTSPOT_RETENTION_DAYS = '7'
    prisma.material.findMany.mockResolvedValue([])
    prisma.hotspot.deleteMany.mockResolvedValue({ count: 0 })

    await task.run()

    const cutoff = prisma.hotspot.deleteMany.mock.calls[0][0].where.createdAt.lt.getTime()
    const expected = Date.now() - 7 * 24 * 60 * 60 * 1000
    expect(Math.abs(cutoff - expected)).toBeLessThan(5000)
    if (prev === undefined) delete process.env.HOTSPOT_RETENTION_DAYS
    else process.env.HOTSPOT_RETENTION_DAYS = prev
  })
})
