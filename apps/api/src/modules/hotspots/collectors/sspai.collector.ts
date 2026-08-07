import type { SourceConfig } from '@prisma/client'
import { load } from 'cheerio'
import type { CollectedHotspot, HotspotCollector } from './hotspot-collector.interface'

interface SspaiListItem {
  id: number
  title?: string
  summary?: string
  released_at?: number
  created_at?: number
  views_count?: number
  custom_tags?: string[] | null
  extract_keywords?: string | null
  author?: { nickname?: string }
}

const MAX_KEYWORDS = 6

/**
 * 少数派采集器：调用 sspai 公开文章列表 API 获取真实文章类热点。
 * - 列表：https://sspai.com/api/v1/articles?limit=N&offset=0，返回真实 title/summary/author
 * - 正文：逐个抓取 https://sspai.com/post/{id}，解析 .article-body 提取纯文本（best-effort）
 * - 热度按阅读量规则计算（不伪造）；摘要来自来源，正文/关键词缺失留待 AI 富化
 */
export class SspaiCollector implements HotspotCollector {
  readonly name = 'sspai'

  private static readonly HOST = 'sspai.com'
  private static readonly LIST_API = 'https://sspai.com/api/v1/articles'
  private static readonly LIST_LIMIT = 10
  private static readonly UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

  supports(source: SourceConfig): boolean {
    return source.url?.includes(SspaiCollector.HOST) ?? false
  }

  async collect(source: SourceConfig, keyword?: string): Promise<CollectedHotspot[]> {
    const res = await fetch(
      `${SspaiCollector.LIST_API}?limit=${SspaiCollector.LIST_LIMIT}&offset=0`,
      {
        headers: { 'User-Agent': SspaiCollector.UA },
        signal: AbortSignal.timeout(15000),
      },
    )
    if (!res.ok) throw new Error(`sspai 采集失败 HTTP ${res.status}`)

    const body = (await res.json()) as { list?: SspaiListItem[] }
    const items = await Promise.all(
      (body?.list ?? []).map((item) => this.toCollected(item, source)),
    )
    const filtered = items.filter((h) => h.title.length > 0)

    if (keyword?.trim()) {
      const kw = keyword.trim().toLowerCase()
      return filtered.filter((h) => h.title.toLowerCase().includes(kw))
    }
    return filtered
  }

  private async toCollected(item: SspaiListItem, source: SourceConfig): Promise<CollectedHotspot> {
    const title = (item.title ?? '').trim()
    const tags = (item.custom_tags ?? []).filter(Boolean).slice(0, MAX_KEYWORDS)
    const keyword =
      tags[0] ??
      item.extract_keywords?.split(/[,，]/)[0]?.trim() ??
      this.firstSegment(title)
    const views = item.views_count ?? 0
    const unix = item.released_at ?? item.created_at

    return {
      title,
      sourceUrl: `https://${SspaiCollector.HOST}/post/${item.id}`,
      collectedAt: unix ? new Date(unix * 1000).toISOString() : new Date().toISOString(),
      sourceText: source.name || '少数派',
      heatScore: views > 0 ? Math.min(99, Math.max(1, Math.round(views / 400))) : undefined,
      keyword,
      keywords: Array.from(new Set(tags)),
      author: item.author?.nickname,
      summary: item.summary || undefined,
      body: await this.fetchBody(item.id),
    }
  }

  /** 抓取文章详情正文，失败或无内容时返回 undefined（best-effort，不阻断采集） */
  private async fetchBody(id: number): Promise<string | undefined> {
    try {
      const res = await fetch(`https://${SspaiCollector.HOST}/post/${id}`, {
        headers: { 'User-Agent': SspaiCollector.UA },
        signal: AbortSignal.timeout(10000),
      })
      if (!res.ok) return undefined
      const html = await res.text()
      const $ = load(html)
      const text = $('.article-body').text().replace(/\s+/g, ' ').trim()
      return text || undefined
    } catch {
      return undefined
    }
  }

  /** 规则提取关键词：取标题首个语义段（与 36kr 采集器同规则） */
  private firstSegment(title: string): string | undefined {
    const segment = title.split(/[丨|,，：:·。]/)[0]?.trim()
    if (!segment) return undefined
    return segment.slice(0, 20)
  }
}
