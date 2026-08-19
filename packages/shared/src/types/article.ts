import type { ArticleStatus, ArticleSourceMode } from '../enums'
import type { MediaFile } from './material'

/** 文章 */
export interface Article {
  id: string
  title?: string | null
  topic?: string | null
  angle?: string | null
  summary?: string | null
  body?: string | null
  status: ArticleStatus
  tags: string[]
  coverImageIds: string[]
  strategyId?: string | null
  styleId?: string | null
  sourceMode: ArticleSourceMode
  archivedFromStatus?: string | null
  createdAt: string
  updatedAt: string
  /** 详情/列表聚合字段 */
  coverImages?: MediaFile[]
  referencedMaterialCount?: number
  /** 引用素材（工作台返回） */
  referencedMaterials?: ArticleMaterialView[]
  /** 下一步建议（列表展示） */
  nextAction?: string | null
  /** 所属分组 id（列表/详情返回） */
  groupIds?: string[]
}

/** 文章-素材引用视图 */
export interface ArticleMaterialView {
  id: string
  materialId: string
  title: string
  type: 'article' | 'media_pack'
  summary?: string | null
  usageType: 'reference' | 'cover_image' | 'evidence'
  note?: string | null
  addedAt: string
  mediaFiles?: MediaFile[]
}

/** 文章列表查询 */
export interface ArticleQuery {
  page?: number
  pageSize?: number
  keyword?: string
  status?: ArticleStatus
  timeRange?: string
  groupId?: string
}

/** 创建文章载荷 */
export interface CreateArticlePayload {
  title?: string
  topic?: string
  angle?: string
  summary?: string
  tags?: string[]
  strategyId?: string
  styleId?: string
}

/** 文章分组 */
export interface ArticleGroup {
  id: string
  name: string
  color?: string | null
  createdAt: string
  updatedAt: string
  /** 分组内文章数（列表接口返回） */
  articleCount?: number
}

/** 创建/更新分组载荷 */
export interface ArticleGroupPayload {
  name: string
  color?: string
}
