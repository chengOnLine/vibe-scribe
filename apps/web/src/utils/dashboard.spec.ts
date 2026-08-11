import { describe, expect, it } from 'vitest'
import { applyRecommendationRefresh } from './dashboard'
import type { Opportunity } from '@vibe-scribe/shared'
import type { DashboardData } from '@/services/dashboard.api'

describe('applyRecommendationRefresh', () => {
  it('刷新成功后只展示本批次返回的推荐', () => {
    const oldRecommendation = { id: 'old' } as Opportunity
    const currentBatchRecommendation = { id: 'current-batch' } as Opportunity
    const dashboard = {
      recommendations: [oldRecommendation],
      opportunityCount: 1,
    } as DashboardData

    applyRecommendationRefresh(dashboard, [currentBatchRecommendation])

    expect(dashboard.recommendations).toEqual([currentBatchRecommendation])
    expect(dashboard.opportunityCount).toBe(1)
  })

  it('本批次为空时清空旧推荐', () => {
    const dashboard = {
      recommendations: [{ id: 'old' } as Opportunity],
      opportunityCount: 1,
    } as DashboardData

    applyRecommendationRefresh(dashboard, [])

    expect(dashboard.recommendations).toEqual([])
    expect(dashboard.opportunityCount).toBe(0)
  })
})
