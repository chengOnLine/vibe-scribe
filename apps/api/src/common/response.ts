/**
 * 统一 API 响应结构
 * 约定：code=0 成功，非 0 业务错误。错误码见 API 契约。
 */

export interface ApiResponse<T = unknown> {
  code: number
  message: string
  data: T
}

export interface PageResult<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
}

/** 错误码 */
export const ApiCode = {
  SUCCESS: 0,
  BAD_REQUEST: 40001,
  VALIDATION_FAILED: 40002,
  NOT_FOUND: 40400,
  CONFLICT: 40900,
  INTERNAL_ERROR: 50000,
  AI_CALL_FAILED: 50010,
  UPLOAD_FAILED: 50020,
} as const

export function ok<T>(data: T, message = 'ok'): ApiResponse<T> {
  return { code: ApiCode.SUCCESS, message, data }
}

export function page<T>(
  items: T[],
  total: number,
  pageNo: number,
  pageSize: number,
): ApiResponse<PageResult<T>> {
  return ok({ items, total, page: pageNo, pageSize })
}

export function fail(
  code: number,
  message: string,
  data: { field?: string } & Record<string, unknown> = {},
): ApiResponse<{ field?: string } & Record<string, unknown>> {
  return { code, message, data }
}
