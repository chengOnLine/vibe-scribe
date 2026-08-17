import type {
  AiMessageRole,
  AiMessageStatus,
  PublishingPlatform,
  RewriteChangeType,
  RewriteProposalStatus,
  VariantGenerationStatus,
} from '../enums'
import type { Article } from './article'
import type { MediaFile } from './material'

export interface CreateAiDraftPayload {
  recommendationId?: string
  hotspotIds?: string[]
  materialIds?: string[]
  styleId: string
  modelId: string
  instruction?: string
}

export interface AiDraftResult {
  articleId: string
  materialIds: string[]
  generationTraceId: string
  degraded: boolean
}

export interface ArticleVariant {
  id: string
  articleId: string
  platform: PublishingPlatform
  styleId?: string | null
  title?: string | null
  body?: string | null
  summary?: string | null
  tags: string[]
  generationStatus: VariantGenerationStatus
  errorMessage?: string | null
  degraded: boolean
  styleFallback: boolean
}

/** 工作台打开文章返回 */
export interface WorkbenchArticle {
  article: Article
  referencedMaterials: Article['referencedMaterials']
  coverImages: MediaFile[]
  variants: ArticleVariant[]
}

/** 保存工作台文章载荷 */
export interface SaveWorkbenchPayload {
  title?: string
  body?: string
  summary?: string
  styleId?: string | null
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
  /** 是否降级为规则占位草稿（无可用模型或候选模型全部失败） */
  degraded?: boolean
}

export type MarkdownBlockKind =
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'quote'
  | 'code'
  | 'table'
  | 'image'

export interface RewriteDiffBlock {
  id: string
  kind: MarkdownBlockKind
  changeType: RewriteChangeType
  originalMarkdown: string
  proposedMarkdown: string
}

export interface ArticleRewriteProposal {
  id: string
  articleId: string
  baseBodyHash: string
  baseUpdatedAt: string
  proposedMarkdown: string
  diffBlocks: RewriteDiffBlock[]
  styleId?: string | null
  modelConfigId?: string | null
  generationTraceId?: string | null
  status: RewriteProposalStatus
  createdAt: string
  updatedAt: string
}

export interface ArticleAiMessage {
  id: string
  role: AiMessageRole
  content: string
  status: AiMessageStatus
  proposalId?: string | null
  errorMessage?: string | null
  createdAt: string
}

export interface WorkbenchAssistantState {
  messages: ArticleAiMessage[]
  pendingProposal?: ArticleRewriteProposal | null
}

export interface CreateRewriteProposalPayload {
  instruction: string
  modelId?: string
  baseBodyHash: string
}

export interface ApplyRewriteProposalPayload {
  acceptedBlockIds: string[]
  baseBodyHash: string
}

export interface ApplyRewriteProposalResult {
  workbench: WorkbenchArticle
  versionId: string
}
