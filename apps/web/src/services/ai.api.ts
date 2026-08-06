import { http } from './http'

export const aiApi = {
  summarizeMaterial: (materialId: string) =>
    http.post<{ summary: string; modelConfigId: string | null; traceId: string }>(
      '/ai/summarize-material',
      { materialId },
    ),
  recommendOpportunities: (payload: { strategyId?: string; limit?: number }) =>
    http.post<{ items: unknown[] }>('/ai/recommend-opportunities', payload),
}
