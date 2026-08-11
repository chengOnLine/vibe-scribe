import type {
  CommonConfigStatus,
  ModelProtocol,
  ModelPurpose,
  PublishingPlatform,
  SourceReliability,
  SourceType,
  StyleStatus,
} from '../enums'

export interface PlatformStyleBinding {
  platform: PublishingPlatform
  styleId: string
  styleName?: string
}

export type StrategyRelevanceMode = 'loose' | 'standard' | 'strict'

/** 内容策略 */
export interface ContentStrategy {
  id: string
  name: string
  industry: string
  description?: string | null
  /** 目标人群 */
  audience: string
  businessGoal?: string | null
  painPoints?: string | null
  /** 建议切入角度 */
  angles?: string | null
  /** 语气与风格 */
  tone?: string | null
  includeKeywords?: string[] | null
  excludeKeywords?: string[] | null
  relevanceMode: StrategyRelevanceMode
  status: CommonConfigStatus
  isCurrent: boolean
  platformStyles?: PlatformStyleBinding[]
  createdAt: string
  updatedAt: string
}

/** 风格规则 */
export interface StyleProfile {
  id: string
  name: string
  description?: string | null
  prompt: string
  status: StyleStatus
  applicablePlatforms?: PublishingPlatform[]
  createdAt: string
  updatedAt: string
}

/** 信源 */
export interface SourceConfig {
  id: string
  name: string
  status: CommonConfigStatus
  type: SourceType
  url?: string | null
  reliability?: SourceReliability | null
  description?: string | null
  createdAt: string
  updatedAt: string
}

/** 模型配置 */
export interface ModelConfig {
  id: string
  protocol: ModelProtocol
  name: string
  modelId: string
  baseUrl: string
  /** 列表/详情只返回脱敏结果 */
  apiKeyMasked: string
  status: CommonConfigStatus
  /** 用途（多选） */
  purposes?: ModelPurpose[]
  description?: string | null
  createdAt: string
  updatedAt: string
}
