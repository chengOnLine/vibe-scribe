import { JuejinCollector } from './juejin.collector'
import type { SourceConfig } from '@prisma/client'

const source = {
  id: 'source-juejin',
  name: '掘金',
  url: 'https://juejin.cn',
  type: 'media_site',
  status: 'active',
} as SourceConfig

/** 与线上 recommend_all_feed 返回一致的结构（字段为实测确认）——热榜 sort_type=200 */
const juejinResponse = {
  data: [
    {
      item_info: {
        article_info: {
          article_id: '7637856870833635343',
          title: 'Cursor 转 Codex 大半个月，聊聊我的真实感受',
          brief_content:
            'Cursor 让我第一次强烈感受到 AI 编程的震撼，Codex 则让我第一次真正感觉到，AI 不只是编程助手。',
          ctime: '1778379468',
          view_count: 75222,
          digg_count: 332,
          cover_image: 'https://p3-xtjj-sign.byteimg.com/cover1.png',
        },
        author_user_info: { user_name: '深小乐' },
      },
    },
    {
      item_info: {
        article_info: {
          article_id: '7637800000000000001',
          title: 'Rust 所有权：写给前端的理解',
          brief_content: '从借用检查器讲起，解释所有权转移。',
          ctime: '1778370000',
          view_count: 8000,
        },
        author_user_info: { user_name: 'Rust社区' },
      },
    },
    // 无 article_info 的条目应被跳过
    { item_info: { some_other: 'data' } },
    { item_info: { article_info: null } },
  ],
}

/** 最新流 sort_type=300 各页响应：游标 f1→f2→f3 逐页不同（实测该流游标真正分页） */
const freshFeedPages: Record<string, unknown> = {
  '0': {
    data: [
      {
        item_info: {
          article_info: {
            article_id: '8000000000000000001',
            title: 'AI 绘画新趋势：从入门到放弃',
            brief_content: '聊聊 AI 绘画一年的变化。',
            ctime: '1786200000',
            view_count: 12000,
            cover_image: 'https://p3-xtjj-sign.byteimg.com/fresh1.png',
          },
          author_user_info: { user_name: '画师小A' },
        },
      },
      {
        item_info: {
          article_info: {
            article_id: '8000000000000000002',
            title: 'Vue 4 正式发布：有哪些亮点',
            brief_content: 'Vue 4 带来了组合式 API 的重大升级。',
            ctime: '1786190000',
            view_count: 5000,
          },
          author_user_info: { user_name: '尤雨溪' },
        },
      },
    ],
    cursor: 'f1',
    has_more: true,
  },
  f1: {
    data: [
      {
        item_info: {
          article_info: {
            article_id: '8000000000000000003',
            title: '用 Deno 写一个命令行工具',
            brief_content: 'Deno 2 的命令行开发体验。',
            ctime: '1786180000',
            view_count: 3000,
          },
          author_user_info: { user_name: 'Deno 官方' },
        },
      },
      {
        item_info: {
          article_info: {
            article_id: '8000000000000000004',
            title: '2026 年前端工程师生存指南',
            brief_content: '技能树与求职方向。',
            ctime: '1786170000',
            view_count: 8000,
          },
          author_user_info: { user_name: '前端老兵' },
        },
      },
    ],
    cursor: 'f2',
    has_more: true,
  },
  f2: {
    data: [
      {
        item_info: {
          article_info: {
            article_id: '8000000000000000005',
            title: '深入浅出 WebAssembly',
            brief_content: '从编译到运行。',
            ctime: '1786160000',
            view_count: 2000,
          },
          author_user_info: { user_name: '吴大佬' },
        },
      },
      {
        item_info: {
          article_info: {
            article_id: '8000000000000000006',
            title: '如何组织大型前端项目',
            brief_content: '架构与目录规范。',
            ctime: '1786150000',
            view_count: 1500,
          },
          author_user_info: { user_name: '架构师老王' },
        },
      },
    ],
    cursor: 'f3',
    has_more: true,
  },
}

/** 模拟掘金 SSR 文章页：正文渲染在 .article-viewer 容器内（实测结构，匿名无需登录） */
const juejinArticlePage = `<!DOCTYPE html>
<html>
<head><style>.markdown-body{font-size:16px}</style></head>
<body>
  <div class="article-viewer markdown-body result">
    <h1>Cursor 转 Codex 大半个月，聊聊我的真实感受</h1>
    <p>Cursor 让我第一次强烈感受到 AI 编程的震撼。</p>
    <p><strong>Codex</strong> 则让我第一次真正感觉到，AI 不只是编程助手。</p>
    <img src="https://p3-xtjj-sign.byteimg.com/body.png" alt="示例图">
  </div>
  <script>window.__NUXT__={}</script>
</body>
</html>`

describe('JuejinCollector', () => {
  const collector = new JuejinCollector()
  const fetchSpy = jest.spyOn(globalThis, 'fetch')

  beforeEach(() => {
    fetchSpy.mockReset()
    // 按请求分发：文章页（/post/）+ 推荐流（按 sort_type 与 cursor 返回热榜或最新流各页）
    fetchSpy.mockImplementation(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url)
      if (u.includes('/post/')) {
        return { ok: true, text: async () => juejinArticlePage } as never
      }
      const body = JSON.parse(String(init?.body ?? '{}')) as { sort_type?: number; cursor?: string }
      if (body.sort_type === 300) {
        const page = freshFeedPages[String(body.cursor ?? '0')]
        return {
          ok: true,
          json: async () => page ?? { data: [], cursor: body.cursor, has_more: false },
        } as never
      }
      return { ok: true, json: async () => juejinResponse } as never
    })
  })

  it('supports 匹配 juejin 域名信源', () => {
    expect(collector.supports(source)).toBe(true)
    expect(collector.supports({ ...source, url: 'https://36kr.com' })).toBe(false)
  })

  it('解析热榜：标题/URL/作者/摘要/热度/发布时间，无 article_info 跳过', async () => {
    const items = await collector.collect(source)
    // 热榜在前（Codex + Rust），后接最新流翻页内容
    expect(items[0]).toMatchObject({
      title: 'Cursor 转 Codex 大半个月，聊聊我的真实感受',
      sourceUrl: 'https://juejin.cn/post/7637856870833635343',
      sourceText: '掘金',
      author: '深小乐',
      summary:
        'Cursor 让我第一次强烈感受到 AI 编程的震撼，Codex 则让我第一次真正感觉到，AI 不只是编程助手。',
    })
    // ctime（秒）转换为采集时间 ISO
    expect(items[0].collectedAt).toBe(new Date(1778379468 * 1000).toISOString())
    // 热度按 view_count 档位映射：75222 → 90，8000 → 60
    expect(items[0].heatScore).toBe(90)
    expect(items[1].heatScore).toBe(60)
    expect(items[1].author).toBe('Rust社区')
    // 封面：feed 带 cover_image 的取回，未带的不出现
    expect(items[0].coverImage).toBe('https://p3-xtjj-sign.byteimg.com/cover1.png')
    expect(items[1].coverImage).toBeUndefined()
  })

  it('热榜 + 最新流按游标翻 3 页合并：数量正确且无重复', async () => {
    const items = await collector.collect(source)
    // 热榜 2 篇有效 + 最新流 3 页 × 2 = 8
    expect(items).toHaveLength(8)
    const urls = items.map((i) => i.sourceUrl)
    expect(new Set(urls).size).toBe(8)
    // 最新流内容来自翻页（前两页条目出现）
    expect(items[2].title).toBe('AI 绘画新趋势：从入门到放弃')
    expect(items[3].title).toBe('Vue 4 正式发布：有哪些亮点')
    expect(items[4].title).toBe('用 Deno 写一个命令行工具')
    expect(items[5].title).toBe('2026 年前端工程师生存指南')
    expect(items[6].title).toBe('深入浅出 WebAssembly')
    expect(items[7].title).toBe('如何组织大型前端项目')
    // 最新流第 3 页也按热度映射
    expect(items[4].heatScore).toBe(45) // 3000 阅读 → 45
  })

  it('抓取文章页正文为结构化 HTML：保留段落/图片/强调，剥离 script/style', async () => {
    const items = await collector.collect(source)
    // 正文来自 post 页 .article-viewer 内层 HTML，经白名单清洗
    expect(items[0].body).toContain('<p>Cursor 让我第一次强烈感受到 AI 编程的震撼。</p>')
    expect(items[0].body).toContain('<strong>Codex</strong>')
    expect(items[0].body).toContain('<img src="https://p3-xtjj-sign.byteimg.com/body.png" alt="示例图">')
    // script/style 与页面级 class 不应残留
    expect(items[0].body).not.toContain('<script')
    expect(items[0].body).not.toContain('<style')
    expect(items[0].body).not.toContain('.markdown-body')
  })

  it('正文抓取失败时正文为空但不阻断采集', async () => {
    fetchSpy.mockImplementation(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url)
      if (u.includes('/post/')) {
        return { ok: false, status: 500 } as never
      }
      const body = JSON.parse(String(init?.body ?? '{}')) as { sort_type?: number; cursor?: string }
      if (body.sort_type === 300) {
        const page = freshFeedPages[String(body.cursor ?? '0')]
        return {
          ok: true,
          json: async () => page ?? { data: [], cursor: body.cursor, has_more: false },
        } as never
      }
      return { ok: true, json: async () => juejinResponse } as never
    })
    const items = await collector.collect(source)
    expect(items).toHaveLength(8)
    expect(items.every((i) => i.body === undefined)).toBe(true)
  })

  it('keyword 过滤标题包含关键词', async () => {
    const items = await collector.collect(source, 'Rust')
    expect(items).toHaveLength(1)
    expect(items[0].title).toBe('Rust 所有权：写给前端的理解')
  })

  it('采集失败 HTTP 异常时抛错', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 500 } as never)
    await expect(collector.collect(source)).rejects.toThrow('掘金采集失败')
  })
})
