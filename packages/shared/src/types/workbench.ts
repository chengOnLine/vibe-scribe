import type { Article } from './article'
import type { MediaFile } from './material'

/** 工作台打开文章返回 */
export interface WorkbenchArticle {
  article: Article
  referencedMaterials: Article['referencedMaterials']
  coverImages: MediaFile[]
}

/** 保存工作台文章载荷 */
export interface SaveWorkbenchPayload {
  title?: string
  body?: string
  summary?: string
  keywords?: string[]
  tags?: string[]
  status?: string
  coverImageIds?: string[]
}

/** 添加引用素材载荷 */
export interface AddWorkbenchMaterialPayload {
  materialIds: string[]
}

/** 设置封面图片载荷 */
export interface UpdateCoverImagesPayload {
  mediaFileIds: string[]
}

/** AI 生成初稿载荷 */
export interface GenerateDraftPayload {
  styleId?: string
  strategyId?: string
  modelId?: string
  instruction?: string
}

/** AI 生成初稿返回 */
export interface GenerateDraftResult {
  title: string
  body: string
  summary?: string
  keywords: string[]
  generationTraceId: string
}
