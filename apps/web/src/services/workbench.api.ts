import { http } from './http'
import type {
  SaveWorkbenchPayload,
  WorkbenchArticle,
  GenerateDraftResult,
} from '@vibe-scribe/shared'

export const workbenchApi = {
  create: (payload: { title?: string; summary?: string }) =>
    http.post<{ articleId: string }>('/workbench/articles', payload ?? {}),
  get: (articleId: string) =>
    http.get<WorkbenchArticle>(`/workbench/articles/${articleId}`),
  save: (articleId: string, payload: SaveWorkbenchPayload) =>
    http.patch<WorkbenchArticle>(`/workbench/articles/${articleId}`, payload),
  saveDraft: (articleId: string, payload: SaveWorkbenchPayload) =>
    http.post<WorkbenchArticle>(`/workbench/articles/${articleId}/save-draft`, payload),
  complete: (articleId: string, payload: SaveWorkbenchPayload) =>
    http.post<WorkbenchArticle>(`/workbench/articles/${articleId}/complete`, payload),
  addMaterials: (articleId: string, materialIds: string[]) =>
    http.post<WorkbenchArticle>(`/workbench/articles/${articleId}/materials`, {
      materialIds,
    }),
  removeMaterial: (articleId: string, materialId: string) =>
    http.delete(`/workbench/articles/${articleId}/materials/${materialId}`),
  setCoverImages: (articleId: string, mediaFileIds: string[]) =>
    http.put<WorkbenchArticle>(`/workbench/articles/${articleId}/cover-images`, {
      mediaFileIds,
    }),
  generate: (articleId: string, payload: Record<string, string>) =>
    http.post<GenerateDraftResult>(`/workbench/articles/${articleId}/generate`, payload),
}
