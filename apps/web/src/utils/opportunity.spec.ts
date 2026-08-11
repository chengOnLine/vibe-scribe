import { describe, expect, it } from 'vitest'
import { opportunitySourceSummary } from './opportunity'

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
})
