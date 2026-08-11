import { http } from './http'
import type {
  OperationLogDetail,
  OperationLogFacets,
  OperationLogListItem,
  OperationLogQuery,
  PageResult,
} from '@vibe-scribe/shared'

/** 操作日志接口客户端 */
export const operationLogApi = {
  list: (params: OperationLogQuery) =>
    http.get<PageResult<OperationLogListItem>>('/operation-logs', { params }),
  detail: (id: string) => http.get<OperationLogDetail>(`/operation-logs/${id}`),
  facets: () => http.get<OperationLogFacets>('/operation-logs/facets'),
}
