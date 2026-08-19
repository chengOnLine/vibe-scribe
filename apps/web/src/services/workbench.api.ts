import { http } from './http'
import type {
  SaveWorkbenchPayload,
  WorkbenchArticle,
  GenerateDraftResult,
  WorkbenchAssistantState,
  CreateRewriteProposalPayload,
  ArticleRewriteProposal,
  ApplyRewriteProposalPayload,
  ApplyRewriteProposalResult,
  CreateAiDraftPayload,
  AiDraftResult,
} from '@vibe-scribe/shared'

export const workbenchApi = {
  create: (payload: { title?: string; summary?: string }) =>
    http.post<{ articleId: string }>('/workbench/articles', payload ?? {}),
  createAiDraft: (payload: CreateAiDraftPayload) =>
    http.post<AiDraftResult>(
      '/workbench/articles/ai-draft',
      payload,
      { timeout: 5 * 60 * 1000 },
    ),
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
  getAssistant: (articleId: string) =>
    http.get<WorkbenchAssistantState>(`/workbench/articles/${articleId}/assistant`),
  createRewriteProposal: (
    articleId: string,
    payload: CreateRewriteProposalPayload,
    options: { signal?: AbortSignal } = {},
  ) =>
    http.post<ArticleRewriteProposal>(
      `/workbench/articles/${articleId}/rewrite-proposals`,
      payload,
      options,
    ),
  getRewriteProposal: (articleId: string, proposalId: string) =>
    http.get<ArticleRewriteProposal>(
      `/workbench/articles/${articleId}/rewrite-proposals/${proposalId}`,
    ),
  applyRewriteProposal: (
    articleId: string,
    proposalId: string,
    payload: ApplyRewriteProposalPayload,
  ) =>
    http.post<ApplyRewriteProposalResult>(
      `/workbench/articles/${articleId}/rewrite-proposals/${proposalId}/apply`,
      payload,
    ),
  rejectRewriteProposal: (articleId: string, proposalId: string) =>
    http.post<{ rejected: boolean }>(
      `/workbench/articles/${articleId}/rewrite-proposals/${proposalId}/reject`,
    ),
}
