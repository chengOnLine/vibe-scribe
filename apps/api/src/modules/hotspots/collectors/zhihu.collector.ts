import type { SourceConfig } from '@prisma/client'
import { load } from 'cheerio'
import type { CollectedHotspot, HotspotCollector } from './hotspot-collector.interface'
import { sanitizeArticleHtml } from '../../../common/html-sanitize'

/** 知乎热榜条目（api/v3/feed/topstory/hot-lists 的 data[].target，问题对象） */
interface ZhihuHotTarget {
  /** 问题 id：19 位大整数超过 Number.MAX_SAFE_INTEGER，解析时已转字符串防精度丢失 */
  id?: string
  title?: string
  excerpt?: string
  created?: number
  author?: { name?: string }
  cover?: string
  thumbnail?: string
}

interface ZhihuHotItem {
  target?: ZhihuHotTarget | null
  detail_text?: string
}

/**
 * 知乎采集器：抓取知乎热榜（https://www.zhihu.com/hot）的真实热点。
 * - 数据来源：https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total（热榜 API）
 *   知乎匿名抓取被反爬拦截（API 返回 401「身份未经过验证」、页面有 zse-ck JS 挑战），
 *   本采集器通过环境变量 ZHIHU_COOKIE 提供登录凭证（在 apps/api/.env 配置，不入库）。
 * - 结构：data[].target = 问题对象 { id, title, excerpt, author.name, created, cover }
 *         data[].detail_text = 热度文本（如 "1234 万热度"）
 * - 热度：优先解析 detail_text 热度文本（真实热度，如 "1234 万热度"→12_340_000）；
 *   无热度文本时按榜单排名映射（榜单按热度排序，排名即真实热度依据）。不伪造。
 * - 正文：逐篇抓取 https://www.zhihu.com/question/{id} SSR 页（带凭证），解析
 *   .RichContent-inner 提取结构化 HTML 并经 sanitizeArticleHtml 白名单清洗（best-effort）
 * - 封面：target.cover / thumbnail（http(s) 开头才接受；知乎问题多数无封面，缺省合法）
 * - 摘要：target.excerpt（知乎自带，不伪造）
 * - URL 归一化：一律 https://www.zhihu.com/question/{id}（无查询参数，稳定去重键）
 */
export class ZhihuCollector implements HotspotCollector {
  readonly name = 'Zhihu'

  private static readonly HOST = 'zhihu'
  private static readonly HOT_API =
    'https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total'
  private static readonly QUESTION_URL = 'https://www.zhihu.com/question'
  private static readonly LIMIT = 50
  private static readonly UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

  supports(source: SourceConfig): boolean {
    return source.url?.includes(ZhihuCollector.HOST) ?? false
  }

  async collect(source: SourceConfig, keyword?: string): Promise<CollectedHotspot[]> {
    const cookie = process.env.ZHIHU_COOKIE?.trim()
    if (!cookie) {
      throw new Error('知乎采集需要登录凭证：请在 apps/api/.env 配置 ZHIHU_COOKIE')
    }

    const list = await this.fetchHotList(cookie)
    const items = await this.collectWithLimit(list, source, cookie)

    if (keyword?.trim()) {
      const kw = keyword.trim().toLowerCase()
      return items.filter((h) => h.title.toLowerCase().includes(kw))
    }
    return items
  }

  /** 拉取热榜列表（带登录凭证），返回条目数组 */
  private async fetchHotList(cookie: string): Promise<ZhihuHotItem[]> {
    const res = await fetch(
      `${ZhihuCollector.HOT_API}?limit=${ZhihuCollector.LIMIT}&desktop=true`,
      {
        headers: {
          'User-Agent': ZhihuCollector.UA,
          Cookie: cookie,
          Referer: 'https://www.zhihu.com/hot',
          Accept: 'application/json, text/plain, */*',
        },
        signal: AbortSignal.timeout(15000),
      },
    )
    if (!res.ok) throw new Error(`知乎采集失败 HTTP ${res.status}`)

    const raw = await res.text()
    // 知乎问题 id 是 19 位大整数，超过 Number.MAX_SAFE_INTEGER（2^53-1），
    // JSON.parse 直接解析会舍入丢失精度（如 2070596968058041957 → …1900），
    // 导致 sourceUrl 指向不存在的问题页、正文抓不到、去重键漂移。
    // 解析前先把所有 12 位以上的 id 数值转成字符串，精度原样保留。
    const safeJson = raw.replace(/"id":(\d{12,})/g, '"id":"$1"')
    const body = JSON.parse(safeJson) as { data?: ZhihuHotItem[] }
    return body?.data ?? []
  }

  /** 并发受限地逐篇采集：5 并发抓正文，单篇失败不阻断其他 */
  private async collectWithLimit(
    list: ZhihuHotItem[],
    source: SourceConfig,
    cookie: string,
  ): Promise<CollectedHotspot[]> {
    const results: Array<CollectedHotspot | null> = []
    let index = 0
    const workers = Array.from(
      { length: Math.min(5, list.length) },
      async () => {
        while (index < list.length) {
          const i = index
          index += 1
          results[i] = await this.toCollected(list[i], source, cookie, i + 1)
        }
      },
    )
    await Promise.all(workers)
    return results.filter((h): h is CollectedHotspot => h !== null)
  }

  private async toCollected(
    item: ZhihuHotItem,
    source: SourceConfig,
    cookie: string,
    rank: number,
  ): Promise<CollectedHotspot | null> {
    const target = item.target
    const title = (target?.title ?? '').trim()
    if (!target?.id || !title) return null

    const created = Number(target.created)
    const publishedAt = created > 0 ? new Date(created * 1000) : new Date()

    return {
      title,
      sourceUrl: `${ZhihuCollector.QUESTION_URL}/${target.id}`,
      collectedAt: publishedAt.toISOString(),
      sourceText: source.name || '知乎',
      heatScore: this.parseHeat(item, rank),
      keyword: this.extractKeyword(title),
      author: target.author?.name?.trim() || undefined,
      summary: target.excerpt?.trim() || undefined,
      body: await this.fetchBody(target.id, cookie),
      coverImage: this.pickCover(target),
    }
  }

  /**
   * 抓取问题页 SSR 正文为结构化 HTML（经白名单清洗），失败或无内容时返回 undefined
   * （best-effort，不阻断采集）。.RichContent-inner 内为问题下方内容的结构化 HTML。
   */
  private async fetchBody(questionId: string, cookie: string): Promise<string | undefined> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch(`${ZhihuCollector.QUESTION_URL}/${questionId}`, {
          headers: {
            'User-Agent': ZhihuCollector.UA,
            Cookie: cookie,
            Accept: 'text/html',
            Referer: 'https://www.zhihu.com/hot',
          },
          signal: AbortSignal.timeout(15000),
        })
        if (!res.ok) {
          await this.delay(attempt === 0 ? 600 : 0)
          continue
        }
        const html = await res.text()
        const $ = load(html)
        const raw = $('.RichContent-inner').first().html() ?? ''
        const sanitized = sanitizeArticleHtml(raw)
        // 清洗后仅剩空白视为无正文
        if (sanitized.replace(/<[^>]+>/g, '').trim()) return sanitized
      } catch {
        // 网络抖动，进入下一轮重试
      }
      await this.delay(attempt === 0 ? 600 : 0)
    }
    return undefined
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  /** 规则提取关键词：取标题首个语义段（与 36氪/掘金采集器一致） */
  private extractKeyword(title: string): string | undefined {
    const segment = title.split(/[丨|,，：:·。]/)[0]?.trim()
    if (!segment) return undefined
    return segment.slice(0, 20)
  }

  /**
   * 热度解析（不伪造）：
   * 1. 优先取热度文本 detail_text（如 "1234 万热度"）解析绝对热度并按档位映射；
   * 2. 无热度文本时按榜单排名映射（榜单按热度排序，排名即真实热度依据）。
   */
  private parseHeat(item: ZhihuHotItem, rank: number): number | undefined {
    const fromText = this.parseHeatText(item.detail_text)
    if (fromText !== undefined) return fromText

    if (rank <= 1) return 99
    if (rank <= 10) return 85
    if (rank <= 20) return 75
    if (rank <= 30) return 65
    if (rank <= 40) return 55
    return 45
  }

  /** 解析热度文本（如 "1234 万热度" → 12_340_000）并映射档位 */
  private parseHeatText(heatText: string | undefined): number | undefined {
    if (!heatText) return undefined
    const match = heatText.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(万|亿)?/i)
    if (!match) return undefined

    const num = parseFloat(match[1])
    if (!(num > 0)) return undefined

    const unit = (match[2] || '').toLowerCase()
    let value = num
    if (unit === '万') value = num * 10_000
    else if (unit === '亿') value = num * 100_000_000

    if (value >= 10_000_000) return 99
    if (value >= 5_000_000) return 90
    if (value >= 1_000_000) return 80
    if (value >= 500_000) return 70
    if (value >= 100_000) return 60
    if (value >= 10_000) return 45
    if (value >= 1_000) return 30
    return 15
  }

  /** 封面：仅接受 http(s) 真实图片 URL，data: 占位或空值返回 undefined（不伪造） */
  private pickCover(target: ZhihuHotTarget): string | undefined {
    const cover = target.cover?.trim() || target.thumbnail?.trim()
    if (cover && /^https?:\/\//.test(cover)) return cover
    return undefined
  }
}
