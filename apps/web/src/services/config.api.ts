import { http } from './http'
import type { PageQuery, PageResult } from '@vibe-scribe/shared'
import type {
  ContentStrategy,
  StyleProfile,
  SourceConfig,
  ModelConfig,
} from '@vibe-scribe/shared'

/** 通用 CRUD + 启停配置模块 */
function crudApi<T, CreatePayload, UpdatePayload>(base: string) {
  return {
    list: (query: PageQuery & Record<string, unknown>) =>
      http.get<PageResult<T>>(`${base}`, { params: query }),
    create: (payload: CreatePayload) => http.post<T>(base, payload),
    update: (id: string, payload: Partial<UpdatePayload>) =>
      http.patch<T>(`${base}/${id}`, payload),
    remove: (id: string) => http.delete<{ deleted: boolean }>(`${base}/${id}`),
    enable: (id: string) => http.post<T>(`${base}/${id}/enable`),
    disable: (id: string) => http.post<T>(`${base}/${id}/disable`),
  }
}

export type StrategyPayload = Partial<ContentStrategy>
export type StylePayload = Partial<StyleProfile>
export type SourcePayload = Partial<SourceConfig>
export type ModelPayload = Partial<
  Omit<ModelConfig, 'apiKeyMasked'> & { apiKey?: string }
>

export const strategyApi = {
  ...crudApi<ContentStrategy, StrategyPayload, StrategyPayload>(
    '/content-strategies',
  ),
  setCurrent: (id: string) =>
    http.post<ContentStrategy>(`/content-strategies/${id}/set-current`),
}

export const styleApi = {
  ...crudApi<StyleProfile, StylePayload, StylePayload>('/styles'),
  archive: (id: string) => http.post<StyleProfile>(`/styles/${id}/archive`),
}

export const sourceApi = crudApi<SourceConfig, SourcePayload, SourcePayload>(
  '/sources',
)

export const modelApi = {
  ...crudApi<ModelConfig, ModelPayload, ModelPayload>('/models'),
  test: (id: string) => http.post(`/models/${id}/test`),
}
