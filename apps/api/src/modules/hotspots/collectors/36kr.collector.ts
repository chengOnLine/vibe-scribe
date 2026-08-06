import type { SourceConfig } from '@prisma/client'
import type { CollectedHotspot, HotspotCollector } from './hotspot-collector.interface'

interface KrItem {
  itemId: number
  templateMaterial?: {
    widgetTitle?: string
    publishTime?: number
    authorName?: string
    statRead?: number
  }
}

/**
 * 36氪采集器：调用 36kr gateway 热榜 API 获取真实文章类热点。
 * - 数据来源：https://gateway.36kr.com/api/mis/nav/home/nav/rank/hot
 * - 热度按阅读量规则计算（不伪造）
 * - 摘要/正文不伪造：本次不抓取正文，仅收集标题/链接/时间/作者/热度
 */
export class Kr36Collector implements HotspotCollector {
  readonly name = '36kr'

  private static readonly HOST = '36kr.com'
  private static readonly API =
    'https://gateway.36kr.com/api/mis/nav/home/nav/rank/hot'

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

    const items = list
      .map((item) => this.toCollected(item, source))
      .filter((h) => h.title.length > 0)

    if (keyword?.trim()) {
      const kw = keyword.trim().toLowerCase()
      return items.filter((h) => h.title.toLowerCase().includes(kw))
    }
    return items
  }

  private toCollected(item: KrItem, source: SourceConfig): CollectedHotspot {
    const tm = item.templateMaterial ?? {}
    const title = (tm.widgetTitle ?? '').trim()
    const read = tm.statRead ?? 0
    const heatScore = read > 0 ? Math.min(99, Math.max(1, Math.round(read / 400))) : undefined
    const keyword = this.extractKeyword(title)

    return {
      title,
      sourceUrl: `https://${Kr36Collector.HOST}/p/${item.itemId}`,
      collectedAt: new Date(tm.publishTime ?? Date.now()).toISOString(),
      sourceText: source.name || '36氪',
      heatScore,
      keyword,
      author: tm.authorName,
    }
  }

  /** 规则提取关键词：取标题首个语义段 */
  private extractKeyword(title: string): string | undefined {
    const segment = title.split(/[丨|,，：:·。]/)[0]?.trim()
    if (!segment) return undefined
    return segment.slice(0, 20)
  }
}
