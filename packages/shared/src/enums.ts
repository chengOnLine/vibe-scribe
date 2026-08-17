/**
 * Vibe Scribe 规范基线枚举（MVP vNext 系列，2026-08-06 确认）
 * 枚举值同时作为 Prisma enum 与 API 传输值使用。
 */

/** 文章状态机：idea → ready_to_draft → draft → completed → archived */
export const ArticleStatus = {
  Idea: 'idea',
  ReadyToDraft: 'ready_to_draft',
  Draft: 'draft',
  Completed: 'completed',
  Archived: 'archived',
} as const
export type ArticleStatus = (typeof ArticleStatus)[keyof typeof ArticleStatus]

/** 素材类型 */
export const MaterialType = {
  Article: 'article',
  MediaPack: 'media_pack',
} as const
export type MaterialType = (typeof MaterialType)[keyof typeof MaterialType]

/** 素材来源 */
export const MaterialSourceType = {
  ManualUpload: 'manual_upload',
  HotspotRadar: 'hotspot_radar',
} as const
export type MaterialSourceType =
  (typeof MaterialSourceType)[keyof typeof MaterialSourceType]

/** 素材状态 */
export const MaterialStatus = {
  Active: 'active',
  Disabled: 'disabled',
  Archived: 'archived',
} as const
export type MaterialStatus = (typeof MaterialStatus)[keyof typeof MaterialStatus]

/** 配置对象通用启停状态（策略/信源/模型） */
export const CommonConfigStatus = {
  Active: 'active',
  Disabled: 'disabled',
} as const
export type CommonConfigStatus =
  (typeof CommonConfigStatus)[keyof typeof CommonConfigStatus]

/** 风格状态 */
export const StyleStatus = {
  Draft: 'draft',
  Active: 'active',
  Disabled: 'disabled',
  Archived: 'archived',
} as const
export type StyleStatus = (typeof StyleStatus)[keyof typeof StyleStatus]

/** 媒体文件类型 */
export const MediaKind = {
  Image: 'image',
  Video: 'video',
} as const
export type MediaKind = (typeof MediaKind)[keyof typeof MediaKind]

/** 文章-素材引用用途 */
export const MaterialUsageType = {
  Reference: 'reference',
  CoverImage: 'cover_image',
  Evidence: 'evidence',
} as const
export type MaterialUsageType =
  (typeof MaterialUsageType)[keyof typeof MaterialUsageType]

/** 引用添加方 */
export const AddedBy = {
  User: 'user',
  System: 'system',
  Ai: 'ai',
} as const
export type AddedBy = (typeof AddedBy)[keyof typeof AddedBy]

/** 发布平台 */
export const PublishingPlatform = {
  Xiaohongshu: 'xiaohongshu',
  Toutiao: 'toutiao',
  Baijiahao: 'baijiahao',
} as const
export type PublishingPlatform =
  (typeof PublishingPlatform)[keyof typeof PublishingPlatform]

/** 创作机会校验状态 */
export const OpportunityVerificationStatus = {
  Verified: 'verified',
  NeedsReview: 'needs_review',
  Degraded: 'degraded',
} as const
export type OpportunityVerificationStatus =
  (typeof OpportunityVerificationStatus)[keyof typeof OpportunityVerificationStatus]

/** 机会关联热点角色 */
export const OpportunityHotspotRole = {
  Primary: 'primary',
  Context: 'context',
  Evidence: 'evidence',
} as const
export type OpportunityHotspotRole =
  (typeof OpportunityHotspotRole)[keyof typeof OpportunityHotspotRole]

/** 平台稿件生成状态 */
export const VariantGenerationStatus = {
  Pending: 'pending',
  Generating: 'generating',
  Success: 'success',
  Failed: 'failed',
} as const
export type VariantGenerationStatus =
  (typeof VariantGenerationStatus)[keyof typeof VariantGenerationStatus]

/** 热点类型（MVP 仅文章类） */
export const HotspotType = {
  Article: 'article',
} as const
export type HotspotType = (typeof HotspotType)[keyof typeof HotspotType]

/** AI 调用目标类型 */
export const GenerationTargetType = {
  Article: 'article',
  ArticleVariant: 'article_variant',
  Material: 'material',
  Hotspot: 'hotspot',
  StyleCheck: 'style_check',
} as const
export type GenerationTargetType =
  (typeof GenerationTargetType)[keyof typeof GenerationTargetType]

/** AI 调用动作 */
export const GenerationAction = {
  GenerateDraft: 'generate_draft',
  Rewrite: 'rewrite',
  ExtractMaterial: 'extract_material',
  Summarize: 'summarize',
  RecommendOpportunities: 'recommend_opportunities',
  CheckQuality: 'check_quality',
} as const
export type GenerationAction =
  (typeof GenerationAction)[keyof typeof GenerationAction]

/** AI 调用状态 */
export const GenerationStatus = {
  Pending: 'pending',
  Success: 'success',
  Failed: 'failed',
} as const
export type GenerationStatus =
  (typeof GenerationStatus)[keyof typeof GenerationStatus]

/** 文章版本来源 */
export const ArticleVersionSource = {
  Manual: 'manual',
  AiGenerate: 'ai_generate',
  AiRewrite: 'ai_rewrite',
  Restore: 'restore',
} as const
export type ArticleVersionSource =
  (typeof ArticleVersionSource)[keyof typeof ArticleVersionSource]

/** 首页推荐对象来源模式 */
export const ArticleSourceMode = {
  Manual: 'manual',
  StrategyHotspot: 'strategy_hotspot',
  RadarSelected: 'radar_selected',
} as const
export type ArticleSourceMode =
  (typeof ArticleSourceMode)[keyof typeof ArticleSourceMode]

/** 信源类型 */
export const SourceType = {
  MediaSite: 'media_site',
  Blog: 'blog',
  Social: 'social',
  Rss: 'rss',
  Manual: 'manual',
} as const
export type SourceType = (typeof SourceType)[keyof typeof SourceType]

/** 信源可信度 */
export const SourceReliability = {
  High: 'high',
  Medium: 'medium',
  Low: 'low',
} as const
export type SourceReliability =
  (typeof SourceReliability)[keyof typeof SourceReliability]

/** 模型协议 */
export const ModelProtocol = {
  OpenaiCompatible: 'openai_compatible',
  Anthropic: 'anthropic',
  CustomHttp: 'custom_http',
} as const
export type ModelProtocol = (typeof ModelProtocol)[keyof typeof ModelProtocol]

/** 模型用途：驱动 AI 任务的路由选择 */
export const ModelPurpose = {
  General: 'general',
  GenerateDraft: 'generate_draft',
  Rewrite: 'rewrite',
  Summarize: 'summarize',
  RecommendOpportunities: 'recommend_opportunities',
  CheckQuality: 'check_quality',
} as const
export type ModelPurpose = (typeof ModelPurpose)[keyof typeof ModelPurpose]

/** 模型用途中文标签 */
export const MODEL_PURPOSE_LABELS: Record<ModelPurpose, string> = {
  [ModelPurpose.General]: '通用（全部任务）',
  [ModelPurpose.GenerateDraft]: '初稿生成',
  [ModelPurpose.Rewrite]: '改写 / 对话修改',
  [ModelPurpose.Summarize]: '素材摘要 / 提取',
  [ModelPurpose.RecommendOpportunities]: '创作角度推荐',
  [ModelPurpose.CheckQuality]: '内容质量检查',
}

/** 时间范围筛选 */
export const TimeRange = {
  Today: 'today',
  ThreeDays: '3d',
  SevenDays: '7d',
  ThirtyDays: '30d',
} as const
export type TimeRange = (typeof TimeRange)[keyof typeof TimeRange]

/** 文章状态中文标签（前端展示） */
export const ARTICLE_STATUS_LABELS: Record<ArticleStatus, string> = {
  [ArticleStatus.Idea]: '灵感',
  [ArticleStatus.ReadyToDraft]: '待起稿',
  [ArticleStatus.Draft]: '草稿',
  [ArticleStatus.Completed]: '已完成',
  [ArticleStatus.Archived]: '已归档',
}

/** 素材类型中文标签 */
export const MATERIAL_TYPE_LABELS: Record<MaterialType, string> = {
  [MaterialType.Article]: '文章素材',
  [MaterialType.MediaPack]: '媒体包',
}

/** 素材来源中文标签 */
export const MATERIAL_SOURCE_LABELS: Record<MaterialSourceType, string> = {
  [MaterialSourceType.ManualUpload]: '人工上传',
  [MaterialSourceType.HotspotRadar]: '热点雷达',
}

/** 素材状态中文标签 */
export const MATERIAL_STATUS_LABELS: Record<MaterialStatus, string> = {
  [MaterialStatus.Active]: '可用',
  [MaterialStatus.Disabled]: '停用',
  [MaterialStatus.Archived]: '已归档',
}

/** 通用启停中文标签 */
export const CONFIG_STATUS_LABELS: Record<CommonConfigStatus, string> = {
  [CommonConfigStatus.Active]: '启用',
  [CommonConfigStatus.Disabled]: '停用',
}

/** 风格状态中文标签 */
export const STYLE_STATUS_LABELS: Record<StyleStatus, string> = {
  [StyleStatus.Draft]: '草稿',
  [StyleStatus.Active]: '启用',
  [StyleStatus.Disabled]: '停用',
  [StyleStatus.Archived]: '已归档',
}

export const OperationActorType = {
  User: 'user',
  System: 'system',
  Ai: 'ai',
  ScheduledTask: 'scheduled_task',
} as const
export type OperationActorType =
  (typeof OperationActorType)[keyof typeof OperationActorType]

export const OperationResult = {
  Success: 'success',
  Failed: 'failed',
  PartialSuccess: 'partial_success',
} as const
export type OperationResult =
  (typeof OperationResult)[keyof typeof OperationResult]

export const OPERATION_ACTOR_TYPE_LABELS: Record<OperationActorType, string> = {
  [OperationActorType.User]: '用户',
  [OperationActorType.System]: '系统',
  [OperationActorType.Ai]: 'AI',
  [OperationActorType.ScheduledTask]: '定时任务',
}

export const OPERATION_RESULT_LABELS: Record<OperationResult, string> = {
  [OperationResult.Success]: '成功',
  [OperationResult.Failed]: '失败',
  [OperationResult.PartialSuccess]: '部分成功',
}

/** AI 改稿提案状态 */
export const RewriteProposalStatus = {
  Pending: 'pending',
  Applied: 'applied',
  Rejected: 'rejected',
  Expired: 'expired',
} as const
export type RewriteProposalStatus =
  (typeof RewriteProposalStatus)[keyof typeof RewriteProposalStatus]

/** Markdown 差异块的变化类型 */
export const RewriteChangeType = {
  Unchanged: 'unchanged',
  Added: 'added',
  Deleted: 'deleted',
  Modified: 'modified',
} as const
export type RewriteChangeType =
  (typeof RewriteChangeType)[keyof typeof RewriteChangeType]

/** 工作台 AI 对话角色 */
export const AiMessageRole = {
  User: 'user',
  Assistant: 'assistant',
} as const
export type AiMessageRole =
  (typeof AiMessageRole)[keyof typeof AiMessageRole]

/** 工作台 AI 消息状态 */
export const AiMessageStatus = {
  Success: 'success',
  Failed: 'failed',
} as const
export type AiMessageStatus =
  (typeof AiMessageStatus)[keyof typeof AiMessageStatus]
