import type { SourceConfig } from '@prisma/client'
import { load } from 'cheerio'
import type { CollectedHotspot, HotspotCollector } from './hotspot-collector.interface'
import { sanitizeArticleHtml } from '../../../common/html-sanitize'

interface JuejinArticleInfo {
  article_id: string
  title?: string
  brief_content?: string
  ctime?: string | number
  view_count?: number
  cover_image?: string
}

interface JuejinItemInfo {
  article_info?: JuejinArticleInfo | null
  author_user_info?: { user_name?: string }
}

/**
 * 掘金采集器：调用掘金推荐流 API 获取真实文章类热点。
 * - 数据来源：https://api.juejin.cn/recommend_api/v1/article/recommend_all_feed
 *   POST { id_type: 2, client_type: 2608, sort_type: 200, cursor: '0', limit: 20 }
 * - 结构：data[].item_info.article_info = { article_id, title, brief_content, ctime, view_count }
 *         data[].item_info.author_user_info.user_name = 作者
 * - 热度按 view_count 档位映射（不伪造）
 * - 摘要取 brief_content（掘金自带）；封面取 article_info.cover_image（约 3 成文章有）
 * - 正文：逐篇抓取 https://juejin.cn/post/{id} SSR 页，解析 .article-viewer 提取结构化
 *   HTML 并经 sanitizeArticleHtml 白名单清洗（保留段落/图片/代码，剥 script/style）
 *   （detail API /content_api/v1/article/detail 匿名不可用返回 err_no:2，故走页面；best-effort）
 */
export class JuejinCollector implements HotspotCollector {
  readonly name = 'Juejin'

  private static readonly HOST = 'juejin'
  private static readonly API =
    'https://api.juejin.cn/recommend_api/v1/article/recommend_all_feed'
  private static readonly PAGE_URL = 'https://juejin.cn/post'
  private static readonly UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

  supports(source: SourceConfig): boolean {
    return source.url?.includes(JuejinCollector.HOST) ?? false
  }

  async collect(source: SourceConfig, keyword?: string): Promise<CollectedHotspot[]> {
    const res = await fetch(JuejinCollector.API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': JuejinCollector.UA,
      },
      body: JSON.stringify({
        id_type: 2,
        client_type: 2608,
        sort_type: 200,
        cursor: '0',
        limit: 20,
      }),
      signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) throw new Error(`掘金采集失败 HTTP ${res.status}`)

    const body = (await res.json()) as { data?: Array<{ item_info?: JuejinItemInfo }> }
    const list = body?.data ?? []

    const items = await this.collectWithLimit(list, source)

    if (keyword?.trim()) {
      const kw = keyword.trim().toLowerCase()
      return items.filter((h) => h.title.toLowerCase().includes(kw))
    }
    return items
  }

  /**
   * 并发受限地逐篇采集：掘金对瞬时并发有限流，20 篇全并发会随机漏抓正文，
   * 按 5 并发分批抓取，减少正文缺失（best-effort，单篇失败不阻断其他）
   */
  private async collectWithLimit(
    list: Array<{ item_info?: JuejinItemInfo }>,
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
          results[i] = await this.toCollected(list[i].item_info, source)
        }
      },
    )
    await Promise.all(workers)
    return results.filter((h): h is CollectedHotspot => h !== null)
  }

  private async toCollected(
    info: JuejinItemInfo | undefined,
    source: SourceConfig,
  ): Promise<CollectedHotspot | null> {
    const article = info?.article_info
    if (!article?.article_id) return null

    const title = (article.title ?? '').trim()
    if (!title) return null

    const ctime = Number(article.ctime)
    const publishedAt = ctime > 0 ? new Date(ctime * 1000) : new Date()

    return {
      title,
      sourceUrl: `https://juejin.cn/post/${article.article_id}`,
      collectedAt: publishedAt.toISOString(),
      sourceText: source.name || '掘金',
      heatScore: this.parseHeat(article.view_count),
      keyword: this.extractKeyword(title),
      author: info?.author_user_info?.user_name?.trim() || undefined,
      summary: article.brief_content?.trim() || undefined,
      body: await this.fetchBody(article.article_id),
      coverImage: article.cover_image?.trim() || undefined,
    }
  }

  /**
   * 抓取文章页 SSR 正文为结构化 HTML（经白名单清洗），失败或无内容时返回 undefined
   * （best-effort，不阻断采集）。.article-viewer 内图片为真实 src（非 data-src 懒加载）。
   */
  private async fetchBody(articleId: string): Promise<string | undefined> {
    // 掘金对并发有限流，偶发失败重试一次可明显提升正文回填率
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch(`${JuejinCollector.PAGE_URL}/${articleId}`, {
          headers: { 'User-Agent': JuejinCollector.UA, Accept: 'text/html' },
          signal: AbortSignal.timeout(15000),
        })
        if (!res.ok) {
          await this.delay(attempt === 0 ? 600 : 0)
          continue
        }
        const html = await res.text()
        const $ = load(html)
        // 提取正文容器内层 HTML（结构+图片），交由白名单清洗器去除 script/style 与属性
        const raw = $('.article-viewer').first().html() ?? ''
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

  /** 规则提取关键词：取标题首个语义段（与 36氪 采集器一致） */
  private extractKeyword(title: string): string | undefined {
    const segment = title.split(/[丨|,，：:·。]/)[0]?.trim()
    if (!segment) return undefined
    return segment.slice(0, 20)
  }

  /**
   * 热度解析：按掘金文章 view_count 档位映射到 1-99（不伪造）。
   * - 75222  → 90
   * - 8000   → 60
   * - <1000  → 30（有阅读但热度一般）
   */
  private parseHeat(viewCount: number | undefined): number | undefined {
    if (viewCount === undefined || viewCount === null) return undefined
    if (viewCount >= 50_000) return 90
    if (viewCount >= 20_000) return 80
    if (viewCount >= 10_000) return 70
    if (viewCount >= 5_000) return 60
    if (viewCount >= 1_000) return 45
    if (viewCount >= 100) return 30
    return 15
  }
}
