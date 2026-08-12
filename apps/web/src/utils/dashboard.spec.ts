import { describe, expect, it } from 'vitest'
import { applyRecommendationRefresh, normalizeDashboardRecommendations } from './dashboard'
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
  it('limits refreshed recommendations to five items', () => {
    const dashboard = {
      recommendations: [],
      opportunityCount: 0,
      hotspotCount: 0,
      materialCount: 0,
    } as DashboardData
    const recommendations = Array.from(
      { length: 6 },
      (_, index) => ({ id: `rec-${index + 1}` }) as Opportunity,
    )

    applyRecommendationRefresh(dashboard, recommendations)

    expect(dashboard.recommendations.map((item) => item.id)).toEqual([
      'rec-1',
      'rec-2',
      'rec-3',
      'rec-4',
      'rec-5',
    ])
    expect(dashboard.opportunityCount).toBe(5)
  })

  it('normalizes loaded dashboard data to five recommendations', () => {
    const dashboard = {
      recommendations: Array.from(
        { length: 7 },
        (_, index) => ({ id: `summary-${index + 1}` }) as Opportunity,
      ),
      opportunityCount: 7,
      hotspotCount: 0,
      materialCount: 0,
    } as DashboardData

    normalizeDashboardRecommendations(dashboard)

    expect(dashboard.recommendations.map((item) => item.id)).toEqual([
      'summary-1',
      'summary-2',
      'summary-3',
      'summary-4',
      'summary-5',
    ])
    expect(dashboard.opportunityCount).toBe(5)
  })
})
