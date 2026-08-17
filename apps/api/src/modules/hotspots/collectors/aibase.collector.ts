import type { SourceConfig } from '@prisma/client'
import { load } from 'cheerio'
import type { CollectedHotspot, HotspotCollector } from './hotspot-collector.interface'
import { sanitizeArticleHtml } from '../../../common/html-sanitize'

/** AIBase 新闻列表条目（列表页 a[href*="/news/"] 内解析） */
interface AibaseListItem {
  id: string
  title: string
  summary?: string
  coverImage?: string
}

/**
 * AIBase 采集器：抓取 AIBase 新闻列表（https://www.aibase.com/zh/news）的真实热点。
 * - 数据来源：列表页 Next.js SSR → a[href*="/news/"] 提取标题(h3)/摘要(.text-surface-500)/封面(img)
 * - 正文：逐篇抓取 https://www.aibase.com/news/{id} 的 .post-content，经 sanitizeArticleHtml 白名单清洗
 * - 封面：列表页 img src（chinaz 图床真实图片 URL，绝对地址）
 * - 热度：AIBase 新闻不显示阅读/浏览/热度数据，heatScore 缺省（来源确实不提供，合法缺省）
 * - 摘要：列表页自带 line-clamp 摘要（不伪造）
 * - URL 归一化：一律 https://www.aibase.com/news/{id}（稳定去重键）
 */
export class AibaseCollector implements HotspotCollector {
  readonly name = 'AIBase'

  private static readonly HOST = 'aibase'
  private static readonly LIST_URL = 'https://www.aibase.com/zh/news'
  private static readonly NEWS_URL = 'https://www.aibase.com/news'
  private static readonly LIMIT = 20
  private static readonly UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

  supports(source: SourceConfig): boolean {
    return source.url?.includes(AibaseCollector.HOST) ?? false
  }

  async collect(source: SourceConfig, keyword?: string): Promise<CollectedHotspot[]> {
    const list = await this.fetchList()
    const items = await this.collectWithLimit(list, source)

    if (keyword?.trim()) {
      const kw = keyword.trim().toLowerCase()
      return items.filter((h) => h.title.toLowerCase().includes(kw))
    }
    return items
  }

  /** 拉取列表页并解析条目（标题/摘要/封面/ID） */
  private async fetchList(): Promise<AibaseListItem[]> {
    const res = await fetch(AibaseCollector.LIST_URL, {
      headers: {
        'User-Agent': AibaseCollector.UA,
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) throw new Error(`AIBase 采集失败 HTTP ${res.status}`)

    const html = await res.text()
    const $ = load(html)
    const items: AibaseListItem[] = []
    const seen = new Set<string>()

    $('a[href*="/news/"]').each((_, el) => {
      if (items.length >= AibaseCollector.LIMIT) return
      const href = $(el).attr('href') ?? ''
      const id = href.match(/\/news\/(\d+)/)?.[1]
      const title = $(el).find('h3').first().text().trim()
      if (!id || !title || seen.has(id)) return
      seen.add(id)
      items.push({
        id,
        title,
        summary: $(el).find('.text-surface-500').first().text().trim() || undefined,
        coverImage: this.normalizeCover($(el).find('img').first().attr('src')),
      })
    })
    return items
  }

  /** 封面 URL 归一化：绝对地址直接用；// 开头补 https:；相对路径拼域名 */
  private normalizeCover(src: string | undefined): string | undefined {
    if (!src?.trim()) return undefined
    const s = src.trim()
    if (/^https?:\/\//i.test(s)) return s
    if (s.startsWith('//')) return `https:${s}`
    if (s.startsWith('/')) return `https://www.aibase.com${s}`
    return s
  }

  /** 并发受限地逐篇采集：5 并发抓正文，单篇失败不阻断其他 */
  private async collectWithLimit(
    list: AibaseListItem[],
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
    item: AibaseListItem,
    source: SourceConfig,
  ): Promise<CollectedHotspot | null> {
    return {
      title: item.title,
      sourceUrl: `${AibaseCollector.NEWS_URL}/${item.id}`,
      collectedAt: new Date().toISOString(),
      sourceText: source.name || 'AIBase',
      keyword: this.extractKeyword(item.title),
      summary: item.summary,
      body: await this.fetchBody(item.id),
      coverImage: item.coverImage,
    }
  }

  /**
   * 抓取详情页正文为结构化 HTML（.post-content 经白名单清洗），失败或无内容时返回 undefined
   * （best-effort，不阻断采集）。重试一次（600ms 退避）。
   */
  private async fetchBody(id: string): Promise<string | undefined> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch(`${AibaseCollector.NEWS_URL}/${id}`, {
          headers: {
            'User-Agent': AibaseCollector.UA,
            Accept: 'text/html',
          },
          signal: AbortSignal.timeout(15000),
        })
        if (!res.ok) {
          await this.delay(attempt === 0 ? 600 : 0)
          continue
        }
        const html = await res.text()
        const $ = load(html)
        const raw = $('.post-content').first().html() ?? ''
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

  /** 规则提取关键词：取标题首个语义段（与 36氪/掘金/知乎采集器一致） */
  private extractKeyword(title: string): string | undefined {
    const segment = title.split(/[丨|,，：:·。]/)[0]?.trim()
    if (!segment) return undefined
    return segment.slice(0, 20)
  }
}
