import { beforeEach, describe, expect, it, vi } from 'vitest'
import { http } from './http'
import { workbenchApi } from './workbench.api'

vi.mock('./http', () => ({
  http: {
    post: vi.fn(),
  },
}))

describe('workbenchApi.createRewriteProposal', () => {
  beforeEach(() => vi.clearAllMocks())

  it('forwards an abort signal as Axios request config', async () => {
    vi.mocked(http.post).mockResolvedValue({ data: { id: 'proposal-1' } } as never)
    const signal = new AbortController().signal
    const payload = { instruction: '优化开头', baseBodyHash: 'hash' }

    await workbenchApi.createRewriteProposal('article-1', payload, { signal })

    expect(http.post).toHaveBeenCalledWith(
      '/workbench/articles/article-1/rewrite-proposals',
      payload,
      { signal },
    )
  })
})
