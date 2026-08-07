import { SspaiCollector } from './sspai.collector'
import type { SourceConfig } from '@prisma/client'

const source = {
  id: 'source-sspai',
  name: '少数派',
  url: 'https://sspai.com',
  type: 'media_site',
  status: 'active',
} as SourceConfig

const listItem = {
  id: 113157,
  title: '写给不会编程的人：AI编程从入门到放弃',
  summary: '作为一名文科生，我（+AI）开发的上架了。',
  released_at: 1786066337,
  created_at: 1786026103,
  views_count: 4000,
  custom_tags: ['AI 编程'],
  extract_keywords: '编程,入门',
  author: { nickname: '日进四海的李洛阳' },
}

const detailHtml = `<div class="page-wrap">
  <div class="article-body" data-v-c065c440>
    <p>这是第一段正文。</p>
    <h2>小节</h2>
    <p>这是第二段正文，包含 AI 相关内容。</p>
  </div>
  <div class="article-comment">评论区</div>
</div>`

describe('SspaiCollector', () => {
  const collector = new SspaiCollector()
  const fetchSpy = jest.spyOn(globalThis, 'fetch')

  beforeEach(() => {
    fetchSpy.mockReset()
    fetchSpy.mockImplementation(async (url: string) => {
      if (String(url).includes('/api/v1/articles')) {
        return {
          ok: true,
          json: async () => ({ list: [listItem] }),
        } as never
      }
      // 详情页：返回内嵌 .article-body 的 HTML
      return {
        ok: true,
        text: async () => detailHtml,
      } as never
    })
  })

  it('supports 匹配 sspai 域名信源', () => {
    expect(collector.supports(source)).toBe(true)
    expect(collector.supports({ ...source, url: 'https://36kr.com' })).toBe(false)
  })

  it('解析真实数据：标题/URL/摘要/作者/时间/关键词/热度', async () => {
    const items = await collector.collect(source)
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      title: '写给不会编程的人：AI编程从入门到放弃',
      sourceUrl: 'https://sspai.com/post/113157',
      sourceText: '少数派',
      summary: '作为一名文科生，我（+AI）开发的上架了。',
      keyword: 'AI 编程',
      keywords: ['AI 编程'],
      author: '日进四海的李洛阳',
    })
    // 4000 阅读 → min(99, round(4000/400)=10) = 10
    expect(items[0].heatScore).toBe(10)
    // released_at 为 Unix 秒 → ISO
    expect(items[0].collectedAt).toBe(new Date(1786066337 * 1000).toISOString())
  })

  it('详情页正文解析为纯文本（.article-body）', async () => {
    const items = await collector.collect(source)
    expect(items[0].body).toContain('这是第一段正文。')
    expect(items[0].body).toContain('AI 相关内容')
  })

  it('正文抓取失败时 body 留空且不抛错', async () => {
    fetchSpy.mockImplementation(async (url: string) => {
      if (String(url).includes('/api/v1/articles')) {
        return { ok: true, json: async () => ({ list: [listItem] }) } as never
      }
      return { ok: false, status: 403 } as never
    })
    const items = await collector.collect(source)
    expect(items).toHaveLength(1)
    expect(items[0].body).toBeUndefined()
  })

  it('keyword 过滤标题包含关键词', async () => {
    const items = await collector.collect(source, 'AI')
    expect(items).toHaveLength(1)
    const none = await collector.collect(source, '完全不存在')
    expect(none).toHaveLength(0)
  })

  it('接口异常时抛错', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 500 } as never)
    await expect(collector.collect(source)).rejects.toThrow('sspai 采集失败')
  })
})
