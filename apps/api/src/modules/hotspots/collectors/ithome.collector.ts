import type { SourceConfig } from '@prisma/client'
import { load } from 'cheerio'
import { sanitizeArticleHtml } from '../../../common/html-sanitize'
import type { CollectedHotspot, HotspotCollector } from './hotspot-collector.interface'

interface IthomeItem {
  newsid?: number
  title?: string
  postdate?: string
  description?: string
  image?: string
  hitcount?: number
  kwdlist?: string[]
  url?: string
}

/**
 * IT之家采集器：调用 IT之家新闻列表接口获取真实文章类热点，逐篇抓取正文/封面。
 * - 数据来源：https://api.ithome.com/json/newslist/news?page=N（GET，匿名可用）
 *   https://www.ithome.com/0/{newsid}.htm（正文 SSR 页，匿名可用）
 * - 结构：newslist[].title / postdate（ISO 毫秒）/ description（来源摘要）/ image（封面缩略图）
 *         / hitcount（阅读数，真实热度）/ kwdlist（来源关键词）/ url（文章相对路径）
 * - 封面：image 字段（来源配图缩略图，不伪造）
 * - 正文：文章页 `#paragraph` 容器结构化 HTML，图片为懒加载 data-original，
 *   先提升为 src 再经 sanitizeArticleHtml 清洗（剥 script/style/事件属性）
 * - 热度：按 hitcount 档位映射（不伪造）
 * - 分页：翻 PAGE_COUNT 页取更多新鲜内容，按 sourceUrl 去重
 */
export class IthomeCollector implements HotspotCollector {
  readonly name = 'Ithome'

  private static readonly HOST = 'ithome'
  private static readonly API = 'https://api.ithome.com/json/newslist/news'
  private static readonly PAGE_BASE = 'https://www.ithome.com'
  /** 翻页数：2 页 ≈ 50 条新鲜文章 */
  private static readonly PAGE_COUNT = 2
  /** 单次采集总条数上限 */
  private static readonly MAX_TOTAL = 60
  private static readonly UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

  supports(source: SourceConfig): boolean {
    return source.url?.includes(IthomeCollector.HOST) ?? false
  }

  async collect(source: SourceConfig, keyword?: string): Promise<CollectedHotspot[]> {
    const list = await this.fetchListPages()

    const items = await this.collectWithLimit(list, source)

    if (keyword?.trim()) {
      const kw = keyword.trim().toLowerCase()
      return items.filter((h) => h.title.toLowerCase().includes(kw))
    }
    return items
  }

  /** 拉取单页新闻列表，返回条目 */
  private async fetchList(page: number): Promise<IthomeItem[]> {
    const res = await fetch(`${IthomeCollector.API}?page=${page}`, {
      headers: { 'User-Agent': IthomeCollector.UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) throw new Error(`IT之家采集失败 HTTP ${res.status}`)

    const body = (await res.json()) as { newslist?: IthomeItem[] }
    return body?.newslist ?? []
  }

  /** 翻页拉取多页列表并拼接（按 sourceUrl 去重，控制总量） */
  private async fetchListPages(): Promise<IthomeItem[]> {
    const seen = new Set<string>()
    const all: IthomeItem[] = []
    for (let page = 1; page <= IthomeCollector.PAGE_COUNT; page += 1) {
      const items = await this.fetchList(page)
      for (const item of items) {
        if (all.length >= IthomeCollector.MAX_TOTAL) break
        const key = IthomeCollector.PAGE_BASE + (item.url ?? '')
        if (seen.has(key)) continue
        seen.add(key)
        all.push(item)
      }
      if (items.length === 0) break
    }
    return all
  }

  /** 并发受限地逐篇采集：5 并发抓正文，单篇失败不阻断其他 */
  private async collectWithLimit(
    list: IthomeItem[],
    source: SourceConfig,
  ): Promise<CollectedHotspot[]> {
    const results: Array<CollectedHotspot | null> = []
    let index = 0
    const workers = Array.from(
      { length: Math.min(5, list.length) },
      async () => {
        while (index < list.length) {
          const i = index
          index += 1
          results[i] = await this.toCollected(list[i], source)
        }
      },
    )
    await Promise.all(workers)
    return results.filter((h): h is CollectedHotspot => h !== null)
  }

  private async toCollected(
    item: IthomeItem,
    source: SourceConfig,
  ): Promise<CollectedHotspot | null> {
    const title = (item.title ?? '').trim()
    const url = (item.url ?? '').trim()
    if (!title || !url) return null

    const pageUrl = `${IthomeCollector.PAGE_BASE}${url}`
    const postdate = item.postdate ? new Date(item.postdate) : new Date()

    return {
      title,
      sourceUrl: pageUrl,
      collectedAt: postdate.toISOString(),
      sourceText: source.name || 'IT之家',
      heatScore: this.parseHeat(item.hitcount),
      keyword: this.extractKeyword(title),
      summary: item.description?.trim() || undefined,
      keywords: item.kwdlist?.filter((k) => k?.trim()) || undefined,
      body: await this.fetchBody(pageUrl),
      coverImage: item.image?.trim() || undefined,
    }
  }

  /**
   * 抓取文章页 SSR 正文为结构化 HTML（经白名单清洗），失败或无内容时返回 undefined
   * （best-effort，不阻断采集）。正文图片为懒加载 data-original，先提升为 src 再清洗，
   * 否则白名单清洗后图片 src 仍是占位图。
   * img.ithome.com 有 Referer 防盗链（带外部站 Referer 返回 403），清洗后给 img
   * 统一补 referrerpolicy="no-referrer"，浏览器加载正文图片时不发送 Referer。
   */
  private async fetchBody(pageUrl: string): Promise<string | undefined> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch(pageUrl, {
          headers: { 'User-Agent': IthomeCollector.UA, Accept: 'text/html' },
          signal: AbortSignal.timeout(15000),
        })
        if (!res.ok) {
          await this.delay(attempt === 0 ? 600 : 0)
          continue
        }
        const html = await res.text()
        const $ = load(html)
        // 懒加载图：data-original 提升为真实 src（占位图 t.png 无展示价值）
        $('img[data-original]').each((_, el) => {
          const real = $(el).attr('data-original')
          if (real) $(el).attr('src', real)
        })
        // 提取正文容器内层 HTML（结构+图片），交由白名单清洗器去除 script/style 与属性
        const raw = $('#paragraph').first().html() ?? ''
        const sanitized = sanitizeArticleHtml(raw)
        // 清洗后仅剩空白视为无正文
        if (sanitized.replace(/<[^>]+>/g, '').trim()) {
          // 防盗链：正文 img 补 no-referrer（白名单清洗器会剥掉该属性，须在清洗后补）
          const $final = load(sanitized)
          $final('img').attr('referrerpolicy', 'no-referrer')
          return $final('body').html() ?? sanitized
        }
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

  /** 规则提取关键词：取标题首个语义段（与 36氪/掘金 采集器一致） */
  private extractKeyword(title: string): string | undefined {
    const segment = title.split(/[丨|,，：:·。]/)[0]?.trim()
    if (!segment) return undefined
    return segment.slice(0, 20)
  }

  /**
   * 热度解析：按 IT之家文章 hitcount（阅读数）档位映射到 1-99（不伪造）。
   * - 2423  → 40
   * - 858   → 20
   * - 331   → 10
   * - 0/缺省 → undefined（无真实热度数据）
   */
  private parseHeat(hitcount: number | undefined): number | undefined {
    if (hitcount === undefined || hitcount === null || hitcount <= 0) return undefined
    if (hitcount >= 100_000) return 90
    if (hitcount >= 50_000) return 80
    if (hitcount >= 20_000) return 70
    if (hitcount >= 10_000) return 60
    if (hitcount >= 5_000) return 50
    if (hitcount >= 2_000) return 40
    if (hitcount >= 1_000) return 30
    if (hitcount >= 500) return 20
    if (hitcount >= 100) return 10
    return 5
  }
}
