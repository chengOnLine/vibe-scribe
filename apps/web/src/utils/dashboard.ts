import type { Opportunity } from '@vibe-scribe/shared'
import type { DashboardData } from '@/services/dashboard.api'

const DASHBOARD_RECOMMENDATION_LIMIT = 5

export function normalizeDashboardRecommendations(dashboard: DashboardData) {
  dashboard.recommendations = dashboard.recommendations.slice(
    0,
    DASHBOARD_RECOMMENDATION_LIMIT,
  )
  dashboard.opportunityCount = dashboard.recommendations.length
}

export function applyRecommendationRefresh(
  dashboard: DashboardData,
  currentBatch: Opportunity[],
) {
  dashboard.recommendations = currentBatch.slice(0, DASHBOARD_RECOMMENDATION_LIMIT)
  dashboard.opportunityCount = dashboard.recommendations.length
}
