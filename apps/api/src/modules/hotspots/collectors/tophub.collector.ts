import type { SourceConfig } from '@prisma/client'
import { load } from 'cheerio'
import type { CollectedHotspot, HotspotCollector } from './hotspot-collector.interface'

/**
 * TopHub 采集器：抓取 https://tophub.today/ 首页聚合榜单的热点。
 * - 数据来源：页面 HTML，通过 cheerio 解析 `.cc-cd` 榜单容器
 * - 结构：`.cc-cd` = 榜单 → `.cc-cd-lb span` = 来源名 / `.cc-cd-sb-st` = 子榜名
 *         `.cc-cd-cb-l > a` = 热点行 → `.t` 标题 / `.s` 排名 / `.e` 热度文本 / href 链接
 * - 过滤：排除淘宝/京东等商品促销榜，仅保留资讯/社区/技术类内容热点
 * - 热度：按 `.e` 文本（如 "901万"）解析并映射到 1-99 档位，不伪造
 */
export class TopHubCollector implements HotspotCollector {
  readonly name = 'TopHub'

  private static readonly HOST = 'tophub.today'
  private static readonly UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

  /** 每个榜单最多采集条数，控制单次采集总量 */
  private static readonly MAX_PER_BOARD = 15
  /** 单次采集总条数上限 */
  private static readonly MAX_TOTAL = 150

  /** 商品促销榜来源黑名单（对内容创作无价值） */
  private static readonly COMMODITY_SOURCES = [
    '淘宝',
    '天猫',
    '京东',
    '拼多多',
    '苏宁',
    '唯品会',
    '今日热卖',
    '实时榜中榜',
    '什么值得买',
    '美团',
    '饿了么',
    '闲鱼',
    '聚划算',
    '贝仓',
    '值得买',
  ]

  /** 子榜名含以下关键词视为商品榜 */
  private static readonly COMMODITY_BOARD_WORDS = ['热销', '月销', '优惠', '券后', '团购', '秒杀', '折扣', '促销']

  supports(source: SourceConfig): boolean {
    return source.url?.includes(TopHubCollector.HOST) ?? false
  }

  async collect(source: SourceConfig, keyword?: string): Promise<CollectedHotspot[]> {
    const res = await fetch(`https://${TopHubCollector.HOST}`, {
      headers: { 'User-Agent': TopHubCollector.UA },
      signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) throw new Error(`TopHub 采集失败 HTTP ${res.status}`)

    const html = await res.text()
    const items = this.parseItems(html)

    if (keyword?.trim()) {
      const kw = keyword.trim().toLowerCase()
      return items.filter((h) => h.title.toLowerCase().includes(kw))
    }
    return items
  }

  private parseItems(html: string): CollectedHotspot[] {
    const $ = load(html)
    const results: CollectedHotspot[] = []

    const boards = $('.cc-cd').get()
    for (const boardEl of boards) {
      if (results.length >= TopHubCollector.MAX_TOTAL) break
      const board = $(boardEl)
      const sourceName = board.find('.cc-cd-lb span').first().text().trim()
      const subBoard = board.find('.cc-cd-sb-st').first().text().trim()

      // 跳过商品促销榜
      if (this.isCommodityBoard(sourceName, subBoard)) continue

      let boardCount = 0
      const rows = board.find('.cc-cd-cb-l > a').get()
      for (const aEl of rows) {
        if (results.length >= TopHubCollector.MAX_TOTAL) break
        if (boardCount >= TopHubCollector.MAX_PER_BOARD) break
        const item = this.parseRow($(aEl), sourceName)
        if (!item) continue
        results.push(item)
        boardCount += 1
      }
    }

    return results
  }

  private isCommodityBoard(sourceName: string, subBoard: string): boolean {
    if (TopHubCollector.COMMODITY_SOURCES.some((s) => sourceName.includes(s))) return true
    return TopHubCollector.COMMODITY_BOARD_WORDS.some((w) => subBoard.includes(w))
  }

  private parseRow($row: any, sourceName: string): CollectedHotspot | null {
    const title = $row.find('.t').first().text().trim()
    if (!title) return null

    const url = $row.attr('href')?.trim()
    if (!url) return null

    const heatText = $row.find('.e').first().text().trim()
    const heatScore = this.parseHeat(heatText)

    return {
      title,
      sourceUrl: url,
      collectedAt: new Date().toISOString(),
      sourceText: sourceName || 'TopHub',
      heatScore,
      keyword: this.extractKeyword(title),
    }
  }

  /** 规则提取关键词：取标题首个语义段（与 36氪 采集器一致） */
  private extractKeyword(title: string): string | undefined {
    const segment = title.split(/[丨|,，：:·。]/)[0]?.trim()
    if (!segment) return undefined
    return segment.slice(0, 20)
  }

  /**
   * 热度解析：提取数字与单位（万/亿/k），换算为绝对数值后按档位映射到 1-99。
   * - "901万" → 9_010_000 → 90
   * - "332万" → 3_320_000 → 80
   * - "55万"  → 550_000   → 70
   * - "1000"  → 1_000     → 30
   */
  private parseHeat(heatText: string): number | undefined {
    if (!heatText) return undefined
    const match = heatText.replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(万|亿|[wk])?/i)
    if (!match) return undefined

    const num = parseFloat(match[1])
    if (!(num > 0)) return undefined

    const unit = (match[2] || '').toLowerCase()
    let value = num
    if (unit === '万' || unit === 'w') value = num * 10_000
    else if (unit === '亿') value = num * 100_000_000
    else if (unit === 'k') value = num * 1_000

    if (value >= 10_000_000) return 99
    if (value >= 5_000_000) return 90
    if (value >= 1_000_000) return 80
    if (value >= 500_000) return 70
    if (value >= 100_000) return 60
    if (value >= 10_000) return 45
    if (value >= 1_000) return 30
    return 15
  }
}
