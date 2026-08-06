import type { TimeRange } from '../enums'

/** 统一 API 响应结构 */
export interface ApiResponse<T = unknown> {
  code: number
  message: string
  data: T
}

/** 分页结果 */
export interface PageResult<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
}

/** 通用分页查询参数 */
export interface PageQuery {
  page?: number
  pageSize?: number
  keyword?: string
}

/** 通用时间范围查询参数 */
export interface TimeRangeQuery {
  timeRange?: TimeRange
}

/** 业务异常错误体（data.field 指明出错字段） */
export interface ApiErrorData {
  field?: string
  [key: string]: unknown
}
