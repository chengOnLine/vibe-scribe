import { IthomeCollector } from './ithome.collector'
import type { SourceConfig } from '@prisma/client'

const source = {
  id: 'source-ithome',
  name: 'IT之家',
  url: 'https://www.ithome.com',
  type: 'media_site',
  status: 'active',
} as SourceConfig

/** 与线上 api.ithome.com/json/newslist/news 返回一致的结构（字段为实测确认） */
const ithomeItem = (overrides: Record<string, unknown>) => ({
  forbidcomment: false,
  kwdlist: ['影之刃零', 'ps5'],
  newsid: 991011,
  title: '《影之刃零》PS5 版宣传片公布，支持自适应扳机、3D 音效、触觉反馈',
  v: '100',
  postdate: '2026-08-18T11:04:26.87',
  orderdate: '2026-08-18T11:04:26.87',
  description: '索尼于今日上午 10:00（北京时间）为国产游戏《影之刃零》举办了一场专属 State of Play 发布会。',
  image: 'https://img.ithome.com/newsuploadfiles/thumbnail/2026/8/991011_240.jpg?r=1787022266870',
  hitcount: 2423,
  commentcount: 30,
  hidecount: false,
  cid: 76,
  nd: 0,
  sid: 0,
  url: '/0/991/011.htm',
  ...overrides,
})

const page1Response = {
  toplist: [],
  newslist: [
    ithomeItem({}),
    ithomeItem({
      newsid: 991010,
      title: '三星 One UI 9 将原生支持设置 Motion Photos 为动态壁纸',
      description: '三星正在为 One UI 9 添加新的功能。',
      image: 'https://img.ithome.com/newsuploadfiles/thumbnail/2026/8/991010_240.jpg?r=1787021000000',
      hitcount: 858,
      commentcount: 14,
      kwdlist: ['三星', 'One UI'],
      url: '/0/991/010.htm',
    }),
    // 无标题的条目应被跳过
    ithomeItem({ title: '', newsid: 990999 }),
    // 无正文入口的条目应被跳过（url 缺失）
    ithomeItem({ newsid: 990998, url: '' }),
  ],
  array: ['三星'],
  lapin: true,
}

const page2Response = {
  toplist: [],
  newslist: [
    ithomeItem({
      newsid: 991013,
      title: 'Apple Arcade 独占游戏《恶魔城：魂之魔导书》上线',
      description: '科乐美宣布该作加入 Apple Arcade。',
      image: 'https://img.ithome.com/newsuploadfiles/thumbnail/2026/8/991013_240.jpg?r=1787023000000',
      hitcount: 1672,
      commentcount: 26,
      kwdlist: ['Apple Arcade', '科乐美'],
      url: '/0/991/013.htm',
    }),
    // 无 image 字段：封面应缺省（不伪造）
    ithomeItem({
      newsid: 991012,
      title: 'IT之家评测：千元机也能流畅跑 AI 大模型',
      description: '实测多款千元机本地推理表现。',
      image: '',
      hitcount: 331,
      commentcount: 3,
      kwdlist: [],
      url: '/0/991/012.htm',
    }),
  ],
  array: [],
  lapin: true,
}

/** 模拟 IT之家文章页 SSR：正文渲染在 #paragraph 容器内，图片为懒加载（data-original） */
const ithomeArticlePage = `<!DOCTYPE html>
<html>
<head><style>.post_content{font-size:16px}</style><title>《影之刃零》PS5 版宣传片公布</title></head>
<body>
  <h1>《影之刃零》PS5 版宣传片公布，支持自适应扳机、3D 音效、触觉反馈</h1>
  <div class="post_content" id="paragraph">
    <p data-vmark="2d5a">索尼于今日上午 10:00（北京时间）为国产游戏《影之刃零》举办了一场专属发布会。</p>
    <p style="text-align: center;">
      <img class="lazy" src="//img.ithome.com/images/v2/t.png" data-original="https://img.ithome.com/newsuploadfiles/2026/8/4a31335f.jpg?x-bce-process=image/resize,w_1200,h_801/format,f_auto" alt="游戏画面">
    </p>
    <p>朋克武侠世界如何呈现，首段实机演示给出答案。</p>
  </div>
  <script>var g_hits=0;</script>
</body>
</html>`

describe('IthomeCollector', () => {
  const collector = new IthomeCollector()
  const fetchSpy = jest.spyOn(globalThis, 'fetch')

  beforeEach(() => {
    fetchSpy.mockReset()
    // 按 URL 分发：文章页（/0/）+ 新闻列表接口（按 page 参数返回各页）
    fetchSpy.mockImplementation(async (url: string | URL | Request) => {
      const u = String(url)
      if (u.includes('www.ithome.com/0/')) {
        return { ok: true, text: async () => ithomeArticlePage } as never
      }
      if (u.includes('/json/newslist/news')) {
        const page = /[?&]page=(\d+)/.exec(u)?.[1] ?? '1'
        return {
          ok: true,
          json: async () => (page === '2' ? page2Response : page1Response),
        } as never
      }
      return { ok: false, status: 404 } as never
    })
  })

  it('supports 匹配 ithome 域名信源', () => {
    expect(collector.supports(source)).toBe(true)
    expect(collector.supports({ ...source, url: 'https://36kr.com' })).toBe(false)
  })

  it('解析列表：标题/URL/摘要/关键词/封面/发布时间，无标题或无 url 跳过', async () => {
    const items = await collector.collect(source)
    expect(items[0]).toMatchObject({
      title: '《影之刃零》PS5 版宣传片公布，支持自适应扳机、3D 音效、触觉反馈',
      sourceUrl: 'https://www.ithome.com/0/991/011.htm',
      sourceText: 'IT之家',
      summary: '索尼于今日上午 10:00（北京时间）为国产游戏《影之刃零》举办了一场专属 State of Play 发布会。',
      keywords: ['影之刃零', 'ps5'],
    })
    // postdate（ISO 毫秒）直接转为采集时间
    expect(items[0].collectedAt).toBe(new Date('2026-08-18T11:04:26.87').toISOString())
    // 封面：image 字段（来源配图缩略图）
    expect(items[0].coverImage).toBe(
      'https://img.ithome.com/newsuploadfiles/thumbnail/2026/8/991011_240.jpg?r=1787022266870',
    )
    // 无 image 的条目封面缺省（不伪造）——第 2 页第二条 991012
    expect(items[3].coverImage).toBeUndefined()
  })

  it('热度按 hitcount 档位映射，无阅读数据缺省', async () => {
    const items = await collector.collect(source)
    expect(items[0].heatScore).toBe(40) // 2423 → 40
    expect(items[1].heatScore).toBe(20) // 858 → 20
    expect(items[2].heatScore).toBe(30) // 1672 → 30
    expect(items[3].heatScore).toBe(10) // 331 → 10
  })

  it('翻页合并第 1/2 页：数量正确且无重复', async () => {
    const items = await collector.collect(source)
    // 第 1 页 2 条有效 + 第 2 页 2 条 = 4
    expect(items).toHaveLength(4)
    const urls = items.map((i) => i.sourceUrl)
    expect(new Set(urls).size).toBe(4)
    expect(items[2].title).toBe('Apple Arcade 独占游戏《恶魔城：魂之魔导书》上线')
  })

  it('抓取文章页正文为结构化 HTML：保留段落/图片，懒加载图提升为 src，剥离 script/style', async () => {
    const items = await collector.collect(source)
    expect(items[0].body).toContain('<p>索尼于今日上午 10:00（北京时间）为国产游戏《影之刃零》举办了一场专属发布会。</p>')
    // 懒加载 data-original 提升为 img src
    expect(items[0].body).toContain(
      '<img src="https://img.ithome.com/newsuploadfiles/2026/8/4a31335f.jpg?x-bce-process=image/resize,w_1200,h_801/format,f_auto" alt="游戏画面" referrerpolicy="no-referrer">',
    )
    expect(items[0].body).toContain('<p>朋克武侠世界如何呈现，首段实机演示给出答案。</p>')
    // script/style 与页面级 class 不应残留
    expect(items[0].body).not.toContain('<script')
    expect(items[0].body).not.toContain('<style')
    expect(items[0].body).not.toContain('post_content')
  })

  it('正文抓取失败时正文为空但不阻断采集', async () => {
    fetchSpy.mockImplementation(async (url: string | URL | Request) => {
      const u = String(url)
      if (u.includes('www.ithome.com/0/')) {
        return { ok: false, status: 500 } as never
      }
      return {
        ok: true,
        json: async () => page1Response,
      } as never
    })
    const items = await collector.collect(source)
    expect(items).toHaveLength(2)
    expect(items.every((i) => i.body === undefined)).toBe(true)
  })

  it('keyword 过滤标题包含关键词', async () => {
    const items = await collector.collect(source, '三星')
    expect(items).toHaveLength(1)
    expect(items[0].title).toBe('三星 One UI 9 将原生支持设置 Motion Photos 为动态壁纸')
  })

  it('采集失败 HTTP 异常时抛错', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 500 } as never)
    await expect(collector.collect(source)).rejects.toThrow('IT之家采集失败')
  })
})
