import type {
  MaterialSourceType,
  MaterialStatus,
  MaterialType,
  MediaKind,
} from '../enums'

/** 媒体文件 */
export interface MediaFile {
  id: string
  kind: MediaKind
  name: string
  mimeType?: string | null
  size?: number | null
  url: string
  thumbnailUrl?: string | null
  sortOrder: number
  createdAt: string
}

/** 素材（文章素材 / 媒体包） */
export interface Material {
  id: string
  type: MaterialType
  title: string
  description?: string | null
  /** 主搜索关键字 */
  keyword: string
  keywords: string[]
  aiSummary?: string | null
  body?: string | null
  myThought?: string | null
  sourceType: MaterialSourceType
  sourceText?: string | null
  originalUrl?: string | null
  sourceId?: string | null
  hotspotId?: string | null
  status: MaterialStatus
  collectedAt?: string | null
  createdAt: string
  updatedAt: string
  /** 媒体包文件（列表返回） */
  mediaFiles?: MediaFile[]
  /** 被文章引用次数 */
  referencedCount?: number
}

/** 素材引用计数（引用关系） */
export interface MaterialReferenceInfo {
  materialId: string
  articleCount: number
  articleTitles: string[]
}

/** 素材列表查询 */
export interface MaterialQuery {
  page?: number
  pageSize?: number
  keyword?: string
  type?: MaterialType | 'all'
  status?: MaterialStatus
  source?: MaterialSourceType
  timeRange?: string
}
