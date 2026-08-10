import type {
  OpportunityHotspotRole,
  OpportunityVerificationStatus,
  PublishingPlatform,
} from '../enums'

/** 首页概览 */
export interface DashboardSummary {
  currentStrategyName?: string | null
  hotspotCount: number
  opportunityCount: number
  materialCount: number
}

export interface OpportunityHotspotEvidence {
  id: string
  title: string
  sourceText?: string | null
  sourceUrl?: string | null
  collectedAt?: string | null
  role: OpportunityHotspotRole
  relevanceScore: number
}

/** 推荐创作角度 */
export interface Opportunity {
  id: string
  hotspotId?: string | null
  title: string
  angle: string
  reason?: string | null
  score: number
  verificationStatus: OpportunityVerificationStatus
  degraded: boolean
  strategyId?: string | null
  strategyName?: string | null
  materialHint?: string | null
  hotspotCount: number
  hotspots: OpportunityHotspotEvidence[]
  warnings: string[]
  createdAt: string
}

/** 刷新推荐载荷 */
export interface RefreshRecommendationsPayload {
  strategyIds?: string[]
  limit?: number
}

/** 从推荐进入创作返回 */
export interface StartWritingResult {
  articleId: string
  materialIds: string[]
  variantPlatforms?: PublishingPlatform[]
  reused?: boolean
}
