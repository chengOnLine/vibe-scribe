import type { HotspotType } from '../enums'

/** 热点（文章类） */
export interface Hotspot {
  id: string
  type: HotspotType
  title: string
  keyword: string
  keywords: string[]
  summary?: string | null
  body?: string | null
  sourceId?: string | null
  sourceName?: string | null
  sourceText?: string | null
  sourceUrl?: string | null
  heatScore?: number | null
  collectedAt?: string | null
  status: 'active' | 'disabled'
  createdAt: string
  updatedAt: string
  /** 已转素材的素材 ID，未转为 null */
  materialId?: string | null
}

/** 热点列表查询 */
export interface HotspotQuery {
  page?: number
  pageSize?: number
  keyword?: string
  sourceId?: string
  status?: string
  timeRange?: string
  sort?: 'heat_desc' | 'latest'
}

/** 热点转素材载荷 */
export interface ConvertHotspotsPayload {
  hotspotIds: string[]
}

/** 热点引用到工作台载荷 */
export interface CiteHotspotsPayload {
  hotspotIds: string[]
  articleId?: string
}
