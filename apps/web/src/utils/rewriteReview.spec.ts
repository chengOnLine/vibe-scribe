import { describe, expect, it } from 'vitest'
import type { RewriteDiffBlock } from '@vibe-scribe/shared'
import { createReviewState, resolveReviewMarkdown, setAllDecisions } from './rewriteReview'

const blocks: RewriteDiffBlock[] = [
  {
    id: 'same',
    kind: 'paragraph',
    changeType: 'unchanged',
    originalMarkdown: '保留',
    proposedMarkdown: '保留',
  },
  {
    id: 'title',
    kind: 'heading',
    changeType: 'modified',
    originalMarkdown: '# 旧',
    proposedMarkdown: '# 新',
  },
  {
    id: 'add',
    kind: 'paragraph',
    changeType: 'added',
    originalMarkdown: '',
    proposedMarkdown: '新增',
  },
]

describe('rewrite review state', () => {
  it('starts changed blocks as pending', () => {
    expect(createReviewState(blocks)).toEqual({ title: 'pending', add: 'pending' })
  })

  it('renders rejected pending blocks from original markdown', () => {
    expect(resolveReviewMarkdown(blocks, { title: 'accepted', add: 'rejected' })).toBe(
      '保留\n\n# 新',
    )
  })

  it('changes only pending decisions when applying a bulk action', () => {
    expect(setAllDecisions({ title: 'rejected', add: 'pending' }, 'accepted')).toEqual({
      title: 'rejected',
      add: 'accepted',
    })
  })
})
