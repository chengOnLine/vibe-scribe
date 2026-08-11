import { describe, expect, it, vi } from 'vitest'
import { dashboardApi } from './dashboard.api'
import { http } from './http'

vi.mock('./http', () => ({
  http: {
    post: vi.fn(),
    get: vi.fn(),
  },
}))

describe('dashboardApi', () => {
  it('刷新推荐请求使用 5 分钟超时', () => {
    vi.mocked(http.post).mockResolvedValue({ data: { items: [] } })

    dashboardApi.refresh(7)

    expect(http.post).toHaveBeenCalledWith(
      '/dashboard/recommendations/refresh',
      { limit: 7 },
      { timeout: 300000 },
    )
  })
})
