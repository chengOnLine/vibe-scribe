import type { SourceConfig } from '@prisma/client'

/** 采集到的热点条目（真实来源数据，不伪造摘要/热度） */
export interface CollectedHotspot {
  title: string
  /** 原始链接 */
  sourceUrl: string
  /** 采集时间（ISO 字符串） */
  collectedAt: string
  /** 来源文本（如 36氪） */
  sourceText: string
  /** 热度（有真实数据时按规则计算，否则省略） */
  heatScore?: number
  /** 关键词（规则提取，可为空） */
  keyword?: string
  /** 作者/来源展示 */
  author?: string
  /** 摘要（来源提供或 AI 生成，可为空） */
  summary?: string
  /** 关键词标签数组（来源提供，可为空） */
  keywords?: string[]
  /** 正文（来源详情可抓取时提供，best-effort，可为空；为结构化 HTML，需先经服务端清洗） */
  body?: string
  /** 封面图 URL（来源提供，可为空） */
  coverImage?: string
}

/** 信源采集器接口 */
export interface HotspotCollector {
  /** 采集器名称（用于日志/调试） */
  readonly name: string
  /** 判断是否支持该信源 */
  supports(source: SourceConfig): boolean
  /** 采集热点，keyword 可选过滤 */
  collect(source: SourceConfig, keyword?: string): Promise<CollectedHotspot[]>
}
