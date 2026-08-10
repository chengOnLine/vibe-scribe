import { http } from './http'
import type { Hotspot, HotspotQuery } from '@vibe-scribe/shared'

export const hotspotApi = {
  list: (query: HotspotQuery) => http.get('/hotspots', { params: query }),
  detail: (id: string) => http.get<Hotspot>(`/hotspots/${id}`),
  collect: (payload?: { sourceIds?: string[]; keyword?: string }) =>
    http.post<{ collectedCount: number; skippedCount: number }>('/hotspots/collect', payload ?? {}),
  /** 清理无正文热点（被素材引用的保留），返回删除/保留数量 */
  cleanup: () =>
    http.post<{ deletedCount: number; skippedReferenced: number }>('/hotspots/cleanup'),
  enrich: (id: string) => http.post<Hotspot>(`/hotspots/${id}/enrich`),
  convertToMaterials: (hotspotIds: string[]) =>
    http.post<{ materialIds: string[] }>('/hotspots/convert-to-materials', {
      hotspotIds,
    }),
  citeToWorkbench: (hotspotIds: string[], articleId?: string) =>
    http.post<{ articleId: string; materialIds: string[] }>(
      '/hotspots/cite-to-workbench',
      { hotspotIds, articleId },
    ),
}
