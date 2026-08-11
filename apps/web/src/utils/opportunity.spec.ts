import { describe, expect, it } from 'vitest'
import { opportunitySourceSummary, opportunityStatusHint } from './opportunity'

describe('opportunitySourceSummary', () => {
  it('summarizes unique sources and review status', () => {
    expect(
      opportunitySourceSummary({
        verificationStatus: 'needs_review',
        hotspots: [
          { id: 'h1', title: '热点1', sourceText: '36氪', role: 'primary', relevanceScore: 90 },
          { id: 'h2', title: '热点2', sourceText: '掘金', role: 'context', relevanceScore: 80 },
          { id: 'h3', title: '热点3', sourceText: '掘金', role: 'evidence', relevanceScore: 70 },
        ],
      }),
    ).toEqual({ sourceCount: 2, label: '待核验' })
  })

  it('turns degraded technical warnings into a compact status hint', () => {
    expect(
      opportunityStatusHint({
        degraded: true,
        warnings: [
          'AI 服务或信源不足，已降级推荐，请人工校验后再发布。',
          'AI 推荐解析失败，已降级为规则推荐：模型调用失败: 529',
        ],
      }),
    ).toEqual({
      label: '规则生成',
      detail: 'AI 暂不可用，已按你的内容策略和热点规则生成。技术信息：模型调用失败: 529',
    })
  })

  it('does not show a status hint for verified AI opportunities', () => {
    expect(opportunityStatusHint({ degraded: false, warnings: [] })).toBeNull()
  })
})
