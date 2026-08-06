import axios, { type AxiosInstance } from 'axios'
import type { ApiResponse } from '@vibe-scribe/shared'

/**
 * HTTP 客户端：
 * - baseURL /api，开发环境由 vite proxy 转发到 3000
 * - 统一解包 ApiResponse{ code, message, data }，code=0 返回 data，否则抛业务错误
 */
export const http: AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 30000,
})

http.interceptors.response.use(
  (response) => {
    const body = response.data as ApiResponse<unknown>
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code === 0) {
        // 让调用方直接拿到 data
        response.data = body.data
        return response
      }
      const err = new Error(body.message) as Error & {
        code?: number
        field?: string
      }
      err.code = body.code
      const data = body.data as { field?: string } | null
      if (data?.field) err.field = data.field
      throw err
    }
    return response
  },
  (error) => {
    const message = error.response?.data?.message ?? error.message ?? '网络错误'
    const wrapped = new Error(message) as Error & {
      code?: number
      field?: string
    }
    wrapped.code = error.response?.data?.code
    throw wrapped
  },
)

/** 统一取 data 的请求封装 */
export async function request<T>(promise: Promise<{ data: T }>): Promise<T> {
  const res = await promise
  return res.data
}
