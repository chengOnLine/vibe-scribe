import { http } from './http'
import type { ArticleQuery, CreateArticlePayload } from '@vibe-scribe/shared'

export const articleApi = {
  list: (query: ArticleQuery) => http.get('/articles', { params: query }),
  detail: (id: string) => http.get(`/articles/${id}`),
  create: (payload: CreateArticlePayload) => http.post('/articles', payload),
  update: (id: string, payload: Partial<CreateArticlePayload>) =>
    http.patch(`/articles/${id}`, payload),
  archive: (id: string) => http.post(`/articles/${id}/archive`),
  restore: (id: string) => http.post(`/articles/${id}/restore`),
  remove: (id: string) => http.delete(`/articles/${id}`),
}
