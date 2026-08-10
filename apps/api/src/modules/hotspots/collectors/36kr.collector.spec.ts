import { Kr36Collector } from './36kr.collector'
import type { SourceConfig } from '@prisma/client'

const source = {
  id: 'source-36kr',
  name: '36氪',
  url: 'https://36kr.com',
  type: 'media_site',
  status: 'active',
} as SourceConfig

/** 热榜列表接口 fixture（与线上一致：widgetImage 可作封面、statRead 映射热度） */
const krResponse = {
  code: 0,
  data: {
    hotRankList: [
      {
        itemId: 1001,
        templateMaterial: {
          widgetTitle: '突发：谷歌AI一夜巨震，Gemini换帅',
          widgetImage: 'https://img.36krcdn.com/hsossms/cover-1001.jpg',
          publishTime: 1785974164289,
          authorName: '36氪编辑部',
          statRead: 50000,
        },
      },
      {
        itemId: 1002,
        templateMaterial: {
          widgetTitle: 'AI 办公产品盘点',
          widgetImage: 'https://img.36krcdn.com/hsossms/cover-1002.jpg',
          publishTime: 1785900000000,
          authorName: '行业观察',
          statRead: 1200,
        },
      },
      // 无热度数据的条目：heatScore 应省略
      {
        itemId: 1003,
        templateMaterial: {
          widgetTitle: '无热度数据示例',
          publishTime: 1785900000000,
          authorName: '匿名',
        },
      },
    ],
  },
}

/** www 版文章页 fixture：含正文容器/摘要，内嵌 script 验证清洗剥除 */
const articleHtml = `<!DOCTYPE html><html><head><title>test</title></head><body>
  <h1 class="article-title">突发：谷歌AI一夜巨震，Gemini换帅</h1>
  <div class="summary">谷歌 AI 部门人事巨变引发行业关注。</div>
  <div class="common-width content articleDetailContent kr-rich-text-wrapper">
    <p>正文第一段：谷歌突然宣布 AI 负责人换帅。</p>
    <p class="image-wrapper"><img src="https://img.36krcdn.com/inline-1.jpg" alt="配图"></p>
    <script>alert(1)</script>
    <style>.fake{color:red}</style>
    <p>正文第二段：新任负责人上任后第一件事。</p>
  </div>
</body></html>`

/** 按 URL 分发：文章页返回 HTML，其余（热榜接口）返回列表 JSON */
function mockFetchByUrl() {
  const fetchSpy = jest.spyOn(globalThis, 'fetch')
  fetchSpy.mockImplementation(async (input: any) => {
    const u = String(input)
    if (u.includes('/p/')) {
      return { ok: true, text: async () => articleHtml } as never
    }
    return { ok: true, json: async () => krResponse } as never
  })
  return fetchSpy
}

describe('Kr36Collector', () => {
  const collector = new Kr36Collector()

  beforeEach(() => {
    jest.restoreAllMocks()
  })

  it('supports 匹配 36kr 域名信源', () => {
    expect(collector.supports(source)).toBe(true)
    expect(collector.supports({ ...source, url: 'https://sspai.com' })).toBe(false)
  })

  it('解析真实数据：标题/URL/时间/作者/封面/热度（按阅读量规则）', async () => {
    mockFetchByUrl()
    const items = await collector.collect(source)
    expect(items).toHaveLength(3)
    expect(items[0]).toMatchObject({
      title: '突发：谷歌AI一夜巨震，Gemini换帅',
      sourceUrl: 'https://36kr.com/p/1001',
      sourceText: '36氪',
      keyword: '突发',
      author: '36氪编辑部',
      coverImage: 'https://img.36krcdn.com/hsossms/cover-1001.jpg',
    })
    // 50000 阅读 → min(99, round(50000/400)=125) = 99；1200 → 3
    expect(items[0].heatScore).toBe(99)
    expect(items[1].heatScore).toBe(3)
    // 无热度数据 → heatScore 省略（不伪造）
    expect(items[2].heatScore).toBeUndefined()
  })

  it('抓取正文为清洗后的结构化 HTML：保留 <p>，剥除 <script>/<style>', async () => {
    mockFetchByUrl()
    const items = await collector.collect(source)
    expect(items[0].body).toBeDefined()
    expect(items[0].body).toContain('<p>')
    expect(items[0].body).toContain('正文第一段')
    expect(items[0].body).not.toContain('<script')
    expect(items[0].body).not.toContain('<style')
    expect(items[0].body).not.toContain('alert')
  })

  it('抓取来源自带摘要 .summary', async () => {
    mockFetchByUrl()
    const items = await collector.collect(source)
    expect(items[0].summary).toBe('谷歌 AI 部门人事巨变引发行业关注。')
  })

  it('keyword 过滤标题包含关键词', async () => {
    mockFetchByUrl()
    const items = await collector.collect(source, '盘点')
    expect(items).toHaveLength(1)
    expect(items[0].title).toContain('盘点')
  })

  it('正文抓取失败不阻断采集（body/summary 为 undefined，条目保留）', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch')
    fetchSpy.mockImplementation(async (input: any) => {
      const u = String(input)
      if (u.includes('/p/')) return { ok: false, status: 500 } as never
      return { ok: true, json: async () => krResponse } as never
    })
    const items = await collector.collect(source)
    expect(items).toHaveLength(3)
    expect(items.every((h) => h.body === undefined)).toBe(true)
    // 封面仍来自列表接口，不依赖正文页
    expect(items[0].coverImage).toBe('https://img.36krcdn.com/hsossms/cover-1001.jpg')
  })

  it('接口异常时抛错', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch')
    fetchSpy.mockResolvedValue({ ok: false, status: 500 } as never)
    await expect(collector.collect(source)).rejects.toThrow('36kr 采集失败')
  })
})
