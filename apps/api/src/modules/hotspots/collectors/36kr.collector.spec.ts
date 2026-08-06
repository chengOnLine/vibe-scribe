import { Kr36Collector } from './36kr.collector'
import type { SourceConfig } from '@prisma/client'

const source = {
  id: 'source-36kr',
  name: '36氪',
  url: 'https://36kr.com',
  type: 'media_site',
  status: 'active',
} as SourceConfig

const krResponse = {
  code: 0,
  data: {
    hotRankList: [
      {
        itemId: 1001,
        templateMaterial: {
          widgetTitle: '突发：谷歌AI一夜巨震，Gemini换帅',
          publishTime: 1785974164289,
          authorName: '36氪编辑部',
          statRead: 50000,
        },
      },
      {
        itemId: 1002,
        templateMaterial: {
          widgetTitle: 'AI 办公产品盘点',
          publishTime: 1785900000000,
          authorName: '行业观察',
          statRead: 1200,
        },
      },
    ],
  },
}

describe('Kr36Collector', () => {
  const collector = new Kr36Collector()
  const fetchSpy = jest.spyOn(globalThis, 'fetch')

  beforeEach(() => {
    fetchSpy.mockReset()
    fetchSpy.mockResolvedValue({
      ok: true,
      json: async () => krResponse,
    } as never)
  })

  it('supports 匹配 36kr 域名信源', () => {
    expect(collector.supports(source)).toBe(true)
    expect(collector.supports({ ...source, url: 'https://sspai.com' })).toBe(false)
  })

  it('解析真实数据：标题/URL/时间/热度（按阅读量规则）', async () => {
    const items = await collector.collect(source)
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({
      title: '突发：谷歌AI一夜巨震，Gemini换帅',
      sourceUrl: 'https://36kr.com/p/1001',
      sourceText: '36氪',
      keyword: '突发',
    })
    // 50000 阅读 → min(99, round(50000/400)=125) = 99；1200 → 3
    expect(items[0].heatScore).toBe(99)
    expect(items[1].heatScore).toBe(3)
  })

  it('keyword 过滤标题包含关键词', async () => {
    const items = await collector.collect(source, '盘点')
    expect(items).toHaveLength(1)
    expect(items[0].title).toContain('盘点')
  })

  it('接口异常时抛错', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 500 } as never)
    await expect(collector.collect(source)).rejects.toThrow('36kr 采集失败')
  })
})
