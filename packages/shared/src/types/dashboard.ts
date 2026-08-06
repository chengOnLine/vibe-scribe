/** 首页概览 */
export interface DashboardSummary {
  currentStrategyName?: string | null
  hotspotCount: number
  opportunityCount: number
  materialCount: number
}

/** 推荐创作角度 */
export interface Opportunity {
  id: string
  hotspotId?: string | null
  title: string
  angle: string
  reason?: string | null
  score: number
  strategyId?: string | null
  strategyName?: string | null
  materialHint?: string | null
  hotspotCount: number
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
}
