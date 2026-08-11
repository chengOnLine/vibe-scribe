import type { OperationActorType, OperationResult } from '../enums'

export interface OperationLogListItem {
  id: string
  actorType: OperationActorType
  actorId?: string | null
  actorName?: string | null
  module: string
  action: string
  result: OperationResult
  targetType?: string | null
  targetId?: string | null
  targetTitle?: string | null
  summary: string
  durationMs?: number | null
  createdAt: string
}

export interface OperationLogDetail extends OperationLogListItem {
  detail?: unknown
  diff?: unknown
  metadata?: unknown
  requestId?: string | null
  correlationId?: string | null
  traceId?: string | null
  taskRunId?: string | null
  method?: string | null
  path?: string | null
  ip?: string | null
  userAgent?: string | null
  errorCode?: string | null
  errorMessage?: string | null
}

export interface OperationLogQuery {
  page?: number
  pageSize?: number
  keyword?: string
  module?: string
  action?: string
  result?: OperationResult
  actorType?: OperationActorType
  targetType?: string
  targetId?: string
  dateFrom?: string
  dateTo?: string
}

export interface OperationLogFacets {
  modules: { value: string; label: string }[]
  actions: { value: string; label: string; module?: string }[]
  results: { value: OperationResult; label: string }[]
  actorTypes: { value: OperationActorType; label: string }[]
}
