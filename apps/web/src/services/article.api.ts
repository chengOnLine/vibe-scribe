import { http } from './http'
import type { ArticleGroup, ArticleGroupPayload, ArticleQuery, CreateArticlePayload } from '@vibe-scribe/shared'

export const articleApi = {
  list: (query: ArticleQuery) => http.get('/articles', { params: query }),
  detail: (id: string) => http.get(`/articles/${id}`),
  create: (payload: CreateArticlePayload) => http.post('/articles', payload),
  update: (id: string, payload: Partial<CreateArticlePayload>) =>
    http.patch(`/articles/${id}`, payload),
  archive: (id: string) => http.post(`/articles/${id}/archive`),
  restore: (id: string) => http.post(`/articles/${id}/restore`),
  remove: (id: string) => http.delete(`/articles/${id}`),
  listGroups: () => http.get<ArticleGroup[]>('/articles/groups'),
  createGroup: (payload: ArticleGroupPayload) =>
    http.post<ArticleGroup>('/articles/groups', payload),
  updateGroup: (id: string, payload: Partial<ArticleGroupPayload>) =>
    http.patch<ArticleGroup>(`/articles/groups/${id}`, payload),
  deleteGroup: (id: string) => http.delete<{ deleted: boolean }>(`/articles/groups/${id}`),
  setArticleGroups: (id: string, groupIds: string[]) =>
    http.post<{ articleId: string; groupIds: string[] }>(`/articles/${id}/groups`, { groupIds }),
  batchDelete: (ids: string[]) =>
    http.post<{ deleted: number }>('/articles/batch-delete', { ids }),
  batchSetGroups: (ids: string[], groupIds: string[]) =>
    http.post<{ affected: number }>('/articles/batch-set-groups', { ids, groupIds }),
  importMarkdown: (files: File[]) => {
    const form = new FormData()
    files.forEach((file) => form.append('files', file))
    return http.post<{ imported: number }>('/articles/import-md', form)
  },
}
