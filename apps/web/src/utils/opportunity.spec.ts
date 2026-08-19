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

  it('turns technical warnings into a compact status hint', () => {
    expect(
      opportunityStatusHint({
        warnings: [
          'AI 推荐解析失败：模型调用失败: 529',
        ],
      }),
    ).toEqual({
      label: '需留意',
      detail: '推荐生成时有提示信息。技术信息：模型调用失败: 529',
    })
  })

  it('does not show a status hint without warnings', () => {
    expect(opportunityStatusHint({ warnings: [] })).toBeNull()
  })
})
