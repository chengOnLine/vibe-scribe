import type { Opportunity } from '@vibe-scribe/shared'
import type { DashboardData } from '@/services/dashboard.api'

export function applyRecommendationRefresh(
  dashboard: DashboardData,
  currentBatch: Opportunity[],
) {
  dashboard.recommendations = currentBatch
  dashboard.opportunityCount = currentBatch.length
}
