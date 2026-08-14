import { ZhihuCollector } from './zhihu.collector'
import type { SourceConfig } from '@prisma/client'

const source = {
  id: 'source-zhihu',
  name: '知乎',
  url: 'https://www.zhihu.com',
  type: 'community',
  status: 'active',
} as SourceConfig

/**
 * 与线上 hot-lists API 结构一致的 fixture（字段为已知公开结构，端到端实测后校准）：
 * data[].target = 问题对象（id/title/excerpt/author/created/voteup_count/cover…），
 * data[].detail_text = 热度文本（如 "1234 万热度"，榜单页面可见）
 */
const zhihuHotListResponse = {
  data: [
    {
      type: 'hot_list_feed',
      target: {
        id: 656789012,
        title: '如何看待 2026 年 AI 编程的普及？',
        excerpt: '随着大模型能力的提升，AI 编程正在深刻改变软件行业的开发方式。',
        author: { name: '张三' },
        created: 1755000000,
        updated: 1755003600,
        voteup_count: 12345,
        comment_count: 123,
        answer_count: 456,
        follower_count: 7890,
        cover: 'https://pic1.zhimg.com/v2-cover.png',
      },
      detail_text: '1234 万热度',
    },
    {
      type: 'hot_list_feed',
      target: {
        id: 656789013,
        title: '如何评价 2026 年世界杯冠军赛？',
        excerpt: '决赛双方展现了极高的技战术水平。',
        author: { name: '李四' },
        created: 1754990000,
        updated: 1754993600,
        voteup_count: 8000,
        answer_count: 300,
        // 无 cover：知乎问题多数无封面，应返回 undefined（不伪造）
      },
      // 无 detail_text：热度按榜单排名映射（排名即真实热度依据）
    },
    // 无有效 target 的条目应被跳过
    { type: 'hot_list_feed', target: null },
    { type: 'hot_list_feed', target: { title: '缺少 id 的问题' } },
  ],
  paging: { is_end: true },
}

/** 模拟知乎问题页 SSR：正文在 .RichContent-inner 容器内（带登录凭证可访问） */
const zhihuQuestionPage = `<!DOCTYPE html>
<html>
<head><style>.RichContent-inner{font-size:16px}</style></head>
<body>
  <div class="QuestionHeader">
    <h1 class="QuestionHeader-title">如何看待 2026 年 AI 编程的普及？</h1>
  </div>
  <div class="RichContent-inner">
    <p>AI 编程的普及正在改变开发者的日常。</p>
    <p><strong>大模型</strong>提升了编码效率，但也带来了新的挑战。</p>
    <img src="https://pic1.zhimg.com/body.png" alt="示例图">
  </div>
  <script>window.__INITIAL_STATE__={}</script>
</body>
</html>`

describe('ZhihuCollector', () => {
  const collector = new ZhihuCollector()
  const fetchSpy = jest.spyOn(globalThis, 'fetch')

  beforeEach(() => {
    process.env.ZHIHU_COOKIE = 'z_c0=test-cookie; d_c0=test; _xsrf=test'
    fetchSpy.mockReset()
    // 按请求分发：问题页（/question/）+ 热榜 API（采集器内部 res.text() 后正则转 id）
    fetchSpy.mockImplementation(async (url: string | URL | Request) => {
      const u = String(url)
      if (u.includes('/question/')) {
        return { ok: true, text: async () => zhihuQuestionPage } as never
      }
      return { ok: true, text: async () => JSON.stringify(zhihuHotListResponse) } as never
    })
  })

  it('supports 匹配 zhihu 域名信源', () => {
    expect(collector.supports(source)).toBe(true)
    expect(collector.supports({ ...source, url: 'https://36kr.com' })).toBe(false)
  })

  it('缺少登录凭证时抛出明确错误', async () => {
    delete process.env.ZHIHU_COOKIE
    await expect(collector.collect(source)).rejects.toThrow('ZHIHU_COOKIE')
  })

  it('解析热榜：标题/URL/作者/摘要/发布时间/热度，无效 target 跳过', async () => {
    const items = await collector.collect(source)
    expect(items[0]).toMatchObject({
      title: '如何看待 2026 年 AI 编程的普及？',
      sourceUrl: 'https://www.zhihu.com/question/656789012',
      sourceText: '知乎',
      author: '张三',
      summary: '随着大模型能力的提升，AI 编程正在深刻改变软件行业的开发方式。',
    })
    // created（秒）转换为采集时间 ISO
    expect(items[0].collectedAt).toBe(new Date(1755000000 * 1000).toISOString())
    // 热度：detail_text "1234 万热度" → 12_340_000 → 99
    expect(items[0].heatScore).toBe(99)
    // 无热度文本时按排名映射：第 2 名 → 85
    expect(items[1].heatScore).toBe(85)
    expect(items[1].author).toBe('李四')
    expect(items[1].summary).toBe('决赛双方展现了极高的技战术水平。')
  })

  it('URL 归一化：一律 question/{id}，无重复', async () => {
    const items = await collector.collect(source)
    const urls = items.map((i) => i.sourceUrl)
    expect(urls).toEqual([
      'https://www.zhihu.com/question/656789012',
      'https://www.zhihu.com/question/656789013',
    ])
    expect(new Set(urls).size).toBe(urls.length)
  })

  it('封面：来源配图返回，无图返回 undefined（不伪造）', async () => {
    const items = await collector.collect(source)
    expect(items[0].coverImage).toBe('https://pic1.zhimg.com/v2-cover.png')
    expect(items[1].coverImage).toBeUndefined()
  })

  it('抓取问题页正文为结构化 HTML：保留段落/图片/强调，剥离 script/style', async () => {
    const items = await collector.collect(source)
    expect(items[0].body).toContain('<p>AI 编程的普及正在改变开发者的日常。</p>')
    expect(items[0].body).toContain('<strong>大模型</strong>')
    expect(items[0].body).toContain('<img src="https://pic1.zhimg.com/body.png" alt="示例图">')
    expect(items[0].body).not.toContain('<script')
    expect(items[0].body).not.toContain('<style')
    expect(items[0].body).not.toContain('RichContent-inner')
  })

  it('正文抓取失败时正文为空但不阻断采集', async () => {
    fetchSpy.mockImplementation(async (url: string | URL | Request) => {
      const u = String(url)
      if (u.includes('/question/')) {
        return { ok: false, status: 403 } as never
      }
      return { ok: true, text: async () => JSON.stringify(zhihuHotListResponse) } as never
    })
    const items = await collector.collect(source)
    expect(items).toHaveLength(2)
    expect(items.every((i) => i.body === undefined)).toBe(true)
  })

  it('19 位大整数 id 保留精度：sourceUrl 不因 JSON.parse 舍入而漂移', async () => {
    // 线上热榜 id 为 19 位大整数（超过 Number.MAX_SAFE_INTEGER），JSON.parse 会舍入
    // （如 2070596968058041957 → 2070596968058041900），采集器须在解析前转字符串。
    // 注意 fixture 必须用原始 JSON 文本：若写成 JS 数字字面量，JSON.stringify 前就已丢精度。
    const bigIdRawText =
      '{"data":[{"type":"hot_list_feed","target":{"id":2070596968058041957,"title":"大整数 id 问题"}}],"paging":{"is_end":true}}'
    fetchSpy.mockImplementation(async (url: string | URL | Request) => {
      const u = String(url)
      if (u.includes('/question/')) {
        return { ok: true, text: async () => zhihuQuestionPage } as never
      }
      return { ok: true, text: async () => bigIdRawText } as never
    })
    const items = await collector.collect(source)
    expect(items).toHaveLength(1)
    expect(items[0].sourceUrl).toBe('https://www.zhihu.com/question/2070596968058041957')
  })

  it('keyword 过滤：仅返回标题命中的条目', async () => {
    const items = await collector.collect(source, 'AI')
    expect(items).toHaveLength(1)
    expect(items[0].title).toBe('如何看待 2026 年 AI 编程的普及？')
  })

  it('HTTP 失败抛出明确错误', async () => {
    fetchSpy.mockImplementation(async () => ({ ok: false, status: 401 }) as never)
    await expect(collector.collect(source)).rejects.toThrow('知乎采集失败 HTTP 401')
  })
})
