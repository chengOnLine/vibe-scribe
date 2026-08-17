import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import RewriteReviewPane from './RewriteReviewPane.vue'
import type { RewriteDiffBlock } from '@vibe-scribe/shared'

const buttonStub = {
  props: ['disabled'],
  template: '<button :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
}

describe('RewriteReviewPane', () => {
  const blocks: RewriteDiffBlock[] = [
    {
      id: 'unchanged',
      kind: 'paragraph',
      changeType: 'unchanged',
      originalMarkdown: '保留段落',
      proposedMarkdown: '保留段落',
    },
    {
      id: 'changed',
      kind: 'heading',
      changeType: 'modified',
      originalMarkdown: '# 旧标题',
      proposedMarkdown: '# 新标题',
    },
  ]

  it('keeps confirmation disabled until every changed block is decided', async () => {
    const wrapper = mount(RewriteReviewPane, {
      props: {
        blocks,
        decisions: { changed: 'pending' },
      },
      global: {
        stubs: {
          NButton: buttonStub,
          NEmpty: true,
          NTag: { template: '<span><slot /></span>' },
        },
      },
    })

    expect(wrapper.findAll('.rewrite-block')).toHaveLength(1)
    expect(wrapper.get('button.confirm-apply').attributes('disabled')).toBeDefined()

    await wrapper.get('button.accept-all').trigger('click')

    expect(wrapper.emitted('decideAll')).toEqual([['accepted']])
  })
})
