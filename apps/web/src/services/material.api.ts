import { http } from './http'
import type { MaterialQuery } from '@vibe-scribe/shared'

export interface CreateArticleMaterialPayload {
  title: string
  body: string
  description?: string
  aiSummary?: string
  myThought?: string
  keywords?: string[]
}

export interface CreateMediaPackPayload {
  title: string
  description?: string
  keywords?: string[]
  mediaFileIds: string[]
}

export interface UpdateMaterialPayload {
  title?: string
  description?: string
  keywords?: string[]
  aiSummary?: string
  body?: string
  myThought?: string
  mediaFileIds?: string[]
}

export const materialApi = {
  list: (query: MaterialQuery) =>
    http.get('/materials', { params: query }),
  detail: (id: string) => http.get(`/materials/${id}`),
  createArticle: (payload: CreateArticleMaterialPayload) =>
    http.post('/materials/articles', payload),
  createMediaPack: (payload: CreateMediaPackPayload) =>
    http.post('/materials/media-packs', payload),
  update: (id: string, payload: UpdateMaterialPayload) =>
    http.patch(`/materials/${id}`, payload),
  remove: (id: string) => http.delete(`/materials/${id}`),
  citeToWorkbench: (id: string, articleId?: string) =>
    http.post<{ articleId: string; materialId: string }>(
      `/materials/${id}/cite-to-workbench`,
      { articleId },
    ),
}

export const uploadApi = {
  upload: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return http.post('/uploads', form)
  },
}
