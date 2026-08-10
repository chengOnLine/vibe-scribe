import type { SourceConfig } from '@prisma/client'
import { load } from 'cheerio'
import { sanitizeArticleHtml } from '../../../common/html-sanitize'
import type { CollectedHotspot, HotspotCollector } from './hotspot-collector.interface'

interface KrItem {
  itemId: number
  templateMaterial?: {
    widgetTitle?: string
    widgetImage?: string
    publishTime?: number
    authorName?: string
    statRead?: number
  }
}

/**
 * 36氪采集器：调用 36kr gateway 热榜 API 获取真实文章类热点，逐篇抓取正文/摘要/封面。
 * - 数据来源：https://gateway.36kr.com/api/mis/nav/home/nav/rank/hot（热榜列表，POST）
 *   https://www.36kr.com/p/{itemId}（正文 SSR 页——必须带 www 子域，36kr.com 无 www 返回反爬验证壳）
 * - 封面：热榜接口 `templateMaterial.widgetImage`（来源配图，不伪造）
 * - 正文/摘要：文章页 `.kr-rich-text-wrapper` 结构化 HTML / `.summary`，经 sanitizeArticleHtml 清洗
 * - 热度：按阅读量 `statRead` 规则计算（不伪造）
 */
export class Kr36Collector implements HotspotCollector {
  readonly name = '36kr'

  private static readonly HOST = '36kr.com'
  private static readonly API =
    'https://gateway.36kr.com/api/mis/nav/home/nav/rank/hot'
  private static readonly PAGE_BASE = 'https://www.36kr.com/p'
  private static readonly UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

  supports(source: SourceConfig): boolean {
    return source.url?.includes(Kr36Collector.HOST) ?? false
  }

  async collect(source: SourceConfig, keyword?: string): Promise<CollectedHotspot[]> {
    const res = await fetch(Kr36Collector.API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partner_id: 'wap',
        param: { siteId: 1, platformId: 2 },
      }),
      signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) throw new Error(`36kr 采集失败 HTTP ${res.status}`)

    const body = (await res.json()) as { code: number; data?: { hotRankList?: KrItem[] } }
    const list = body?.data?.hotRankList ?? []
    if (body.code !== 0) throw new Error(`36kr 接口返回异常 code=${body.code}`)

    const items = await this.collectWithLimit(list, source)

    if (keyword?.trim()) {
      const kw = keyword.trim().toLowerCase()
      return items.filter((h) => h.title.toLowerCase().includes(kw))
    }
    return items
  }

  /** 并发受限地逐篇采集：5 并发抓正文，单篇失败不阻断其他 */
  private async collectWithLimit(
    list: KrItem[],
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
    item: KrItem,
    source: SourceConfig,
  ): Promise<CollectedHotspot | null> {
    const tm = item.templateMaterial ?? {}
    const title = (tm.widgetTitle ?? '').trim()
    if (!title) return null

    const read = tm.statRead ?? 0
    const heatScore = read > 0 ? Math.min(99, Math.max(1, Math.round(read / 400))) : undefined
    const page = await this.fetchArticlePage(item.itemId)

    return {
      title,
      sourceUrl: `https://${Kr36Collector.HOST}/p/${item.itemId}`,
      collectedAt: new Date(tm.publishTime ?? Date.now()).toISOString(),
      sourceText: source.name || '36氪',
      heatScore,
      keyword: this.extractKeyword(title),
      author: tm.authorName,
      summary: page.summary,
      body: page.body,
      coverImage: tm.widgetImage?.trim() || undefined,
    }
  }

  /**
   * 抓取 www 版文章页正文与摘要（best-effort，失败返回空对象不阻断采集）。
   * 36kr.com（无 www）对抓取返回反爬验证壳，必须用 www 子域；
   * 正文容器 `.kr-rich-text-wrapper` 内为结构化 HTML，交由白名单清洗器去除 script/style 与属性。
   */
  private async fetchArticlePage(
    itemId: number,
  ): Promise<{ body?: string; summary?: string }> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch(`${Kr36Collector.PAGE_BASE}/${itemId}`, {
          headers: { 'User-Agent': Kr36Collector.UA, Accept: 'text/html' },
          signal: AbortSignal.timeout(15000),
        })
        if (!res.ok) {
          await this.delay(attempt === 0 ? 600 : 0)
          continue
        }
        const html = await res.text()
        const $ = load(html)
        const summary = $('.summary').first().text().trim() || undefined
        const raw = $('.kr-rich-text-wrapper').first().html() ?? ''
        const sanitized = sanitizeArticleHtml(raw)
        // 清洗后仅剩空白视为无正文
        if (sanitized.replace(/<[^>]+>/g, '').trim()) {
          return { body: sanitized, summary }
        }
        return { summary }
      } catch {
        // 网络抖动，进入下一轮重试
      }
      await this.delay(attempt === 0 ? 600 : 0)
    }
    return {}
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  /** 规则提取关键词：取标题首个语义段 */
  private extractKeyword(title: string): string | undefined {
    const segment = title.split(/[丨|,，：:·。]/)[0]?.trim()
    if (!segment) return undefined
    return segment.slice(0, 20)
  }
}
