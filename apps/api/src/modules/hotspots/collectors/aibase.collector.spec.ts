import { AibaseCollector } from './aibase.collector'
import type { SourceConfig } from '@prisma/client'

const source = {
  id: 'source-aibase',
  name: 'AIBase',
  url: 'https://www.aibase.com/zh/news',
  type: 'news',
  status: 'active',
} as SourceConfig

/** 与线上列表页结构一致的 fixture（Next.js SSR，实测 2026-08-17）：
 *  a[href*="/news/"] 内：h3 标题 / .text-surface-500 摘要 / img 封面（chinaz 图床绝对地址） */
const aibaseListHtml = `<!DOCTYPE html>
<html>
<body>
  <main>
    <div class="grid grid-cols-1 md:grid-cols-1 gap-6 w-full">
      <div class="flex flex-col">
        <a href="/news/30406">
          <div class="flex flex-col flex-1 space-y-2">
            <div class="text-sm text-gray-400"><span>刚刚</span><span>.</span><span>AIbase</span></div>
            <div class="w-full"><h3 class="line-clamp-2">苹果蓄势待发！正与各大出版商密谋付费引入实时新闻</h3></div>
            <div class="py-2 hidden md:block"><div class="text-[15px] line-clamp-2 text-surface-500">苹果正与多家新闻出版商洽谈，拟为下一代 Siri AI 引入实时新闻及各类时事资讯检索能力。</div></div>
          </div>
          <div class="w-40 h-32"><img src="https://upload.chinaz.com/2026/0817/6392258559202141793281588.jpg" alt="封面"></div>
        </a>
      </div>
      <div class="flex flex-col">
        <a href="/news/30405">
          <div class="flex flex-col flex-1 space-y-2">
            <div class="text-sm text-gray-400"><span>刚刚</span><span>.</span><span>AIbase</span></div>
            <div class="w-full"><h3 class="line-clamp-2">阿里发布AI音乐模型HappyShrimp 1.0 自然语言创作打破音乐生产门槛</h3></div>
            <div class="py-2 hidden md:block"><div class="text-[15px] line-clamp-2 text-surface-500">8月17日，阿里发布AI音乐模型。</div></div>
          </div>
          <div class="w-40 h-32"><img src="https://pic.chinaz.com/picmap/thumb/202606091001083137_1.jpg" alt="封面"></div>
        </a>
      </div>
      <!-- 无 h3 标题的链接应被跳过 -->
      <a href="/news/99999"><div>只有文本没有 h3</div></a>
    </div>
  </main>
</body>
</html>`

/** 与线上详情页结构一致的 fixture：标题 h1 + 正文 .post-content（含段落/图片，另带 script/style 验证清洗） */
const aibaseDetailHtml = `<!DOCTYPE html>
<html>
<head><style>.post-content{font-size:16px}</style></head>
<body>
  <h1>苹果蓄势待发！正与各大出版商密谋付费引入实时新闻</h1>
  <div class="post-content">
    <p>为了让备受瞩目的下一代 Siri AI 具备强大的实时信息检索能力，苹果公司近期正与各大新闻出版商展开深入洽谈。</p>
    <p><strong>苹果</strong>并没有采用行业常见的固定大包干授权费，而是倾向于按使用量付费的动态补偿机制。</p>
    <img src="https://upload.chinaz.com/body.png" alt="正文图">
  </div>
  <script>window.__INITIAL_STATE__={}</script>
</body>
</html>`

describe('AibaseCollector', () => {
  const collector = new AibaseCollector()
  const fetchSpy = jest.spyOn(globalThis, 'fetch')

  beforeEach(() => {
    fetchSpy.mockReset()
    // 按请求分发：详情页（/news/{id} 数字路径）+ 列表页
    fetchSpy.mockImplementation(async (url: string | URL | Request) => {
      const u = String(url)
      if (/\/news\/\d+/.test(u)) {
        return { ok: true, text: async () => aibaseDetailHtml } as never
      }
      return { ok: true, text: async () => aibaseListHtml } as never
    })
  })

  it('supports 匹配 aibase 域名信源', () => {
    expect(collector.supports(source)).toBe(true)
    expect(collector.supports({ ...source, url: 'https://36kr.com' })).toBe(false)
  })

  it('解析列表：标题/URL/摘要/封面，无 h3 条目跳过', async () => {
    const items = await collector.collect(source)
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({
      title: '苹果蓄势待发！正与各大出版商密谋付费引入实时新闻',
      sourceUrl: 'https://www.aibase.com/news/30406',
      sourceText: 'AIBase',
      summary: '苹果正与多家新闻出版商洽谈，拟为下一代 Siri AI 引入实时新闻及各类时事资讯检索能力。',
    })
    expect(items[1].sourceUrl).toBe('https://www.aibase.com/news/30405')
  })

  it('URL 归一化：一律 /news/{id}，无重复', async () => {
    const items = await collector.collect(source)
    const urls = items.map((i) => i.sourceUrl)
    expect(new Set(urls).size).toBe(urls.length)
    expect(urls.every((u) => /^https:\/\/www\.aibase\.com\/news\/\d+$/.test(u))).toBe(true)
  })

  it('封面：来源配图 URL 保留；无图返回 undefined（不伪造）', async () => {
    const items = await collector.collect(source)
    expect(items[0].coverImage).toBe(
      'https://upload.chinaz.com/2026/0817/6392258559202141793281588.jpg',
    )
    expect(items[1].coverImage).toBe('https://pic.chinaz.com/picmap/thumb/202606091001083137_1.jpg')
  })

  it('抓取详情页正文为结构化 HTML：保留段落/图片/强调，剥离 script/style', async () => {
    const items = await collector.collect(source)
    expect(items[0].body).toContain('<p>为了让备受瞩目的下一代 Siri AI 具备强大的实时信息检索能力')
    expect(items[0].body).toContain('<strong>苹果</strong>')
    expect(items[0].body).toContain('<img src="https://upload.chinaz.com/body.png"')
    expect(items[0].body).not.toContain('<script')
    expect(items[0].body).not.toContain('<style')
    expect(items[0].body).not.toContain('post-content')
  })

  it('正文抓取失败时正文为空但不阻断采集', async () => {
    fetchSpy.mockImplementation(async (url: string | URL | Request) => {
      const u = String(url)
      if (/\/news\/\d+/.test(u)) {
        return { ok: false, status: 403 } as never
      }
      return { ok: true, text: async () => aibaseListHtml } as never
    })
    const items = await collector.collect(source)
    expect(items).toHaveLength(2)
    expect(items.every((i) => i.body === undefined)).toBe(true)
  })

  it('热度：AIBase 不提供阅读/浏览数据，heatScore 缺省（合法）', async () => {
    const items = await collector.collect(source)
    expect(items.every((i) => i.heatScore === undefined)).toBe(true)
  })

  it('keyword 过滤：仅返回标题命中的条目', async () => {
    const items = await collector.collect(source, '阿里')
    expect(items).toHaveLength(1)
    expect(items[0].title).toBe('阿里发布AI音乐模型HappyShrimp 1.0 自然语言创作打破音乐生产门槛')
  })

  it('HTTP 失败抛出明确错误', async () => {
    fetchSpy.mockImplementation(async () => ({ ok: false, status: 500 }) as never)
    await expect(collector.collect(source)).rejects.toThrow('AIBase 采集失败 HTTP 500')
  })
})
