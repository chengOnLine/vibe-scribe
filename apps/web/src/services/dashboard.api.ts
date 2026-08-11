import { http } from './http'
import type { DashboardSummary, Opportunity, StartWritingResult } from '@vibe-scribe/shared'

export interface DashboardData extends DashboardSummary {
  articleCount?: number
  recommendations: Opportunity[]
}

export const dashboardApi = {
  summary: () => http.get<DashboardData>('/dashboard'),
  refresh: (limit = 5) =>
    http.post<{ items: Opportunity[] }>(
      '/dashboard/recommendations/refresh',
      { limit },
      { timeout: 5 * 60 * 1000 },
    ),
  startWriting: (recommendationId: string) =>
    http.post<StartWritingResult>(
      `/dashboard/recommendations/${recommendationId}/start-writing`,
    ),
}
