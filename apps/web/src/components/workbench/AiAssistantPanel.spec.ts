import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AiAssistantPanel from './AiAssistantPanel.vue'
import type {
  ArticleAiMessage,
  ArticleMaterialView,
  ArticleRewriteProposal,
  ModelConfig,
  StyleProfile,
} from '@vibe-scribe/shared'

const buttonStub = {
  props: ['disabled'],
  template: '<button :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>',
}

describe('AiAssistantPanel', () => {
  it('preserves draft input but blocks sending while a proposal is pending', async () => {
    const pendingProposal: ArticleRewriteProposal = {
      id: 'proposal-1',
      articleId: 'article-1',
      baseBodyHash: 'hash',
      baseUpdatedAt: '2026-08-17T00:00:00.000Z',
      proposedMarkdown: '# 新标题',
      diffBlocks: [],
      status: 'pending',
      createdAt: '2026-08-17T00:00:00.000Z',
      updatedAt: '2026-08-17T00:00:00.000Z',
    }

    const wrapper = mount(AiAssistantPanel, {
      props: {
        messages: [] as ArticleAiMessage[],
        pendingProposal,
        referencedMaterials: [] as ArticleMaterialView[],
        styles: [] as StyleProfile[],
        models: [] as ModelConfig[],
        selectedStyleId: null,
        selectedModelId: null,
        collapsed: false,
        archived: false,
        loading: false,
      },
      global: {
        stubs: {
          NButton: buttonStub,
          NTag: { template: '<span><slot /></span>' },
          NSelect: true,
          NEmpty: true,
        },
      },
    })

    await wrapper.get('textarea').setValue('继续优化标题')

    expect(wrapper.text()).toContain('请先应用或拒绝当前提案')
    expect(wrapper.get('button.send-button').attributes('disabled')).toBeDefined()

    await wrapper.get('button.send-button').trigger('click')

    expect(wrapper.emitted('send')).toBeUndefined()
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('继续优化标题')
  })
})
