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

  it('distinguishes conversation messages without visible role labels', () => {
    const wrapper = mount(AiAssistantPanel, {
      props: {
        messages: [
          {
            id: 'user-1',
            role: 'user',
            content: '修改开头',
            status: 'success',
            createdAt: '2026-08-17T00:00:00.000Z',
          },
          {
            id: 'assistant-1',
            role: 'assistant',
            content: '已生成 1 个变化块，请审阅。',
            status: 'success',
            proposalId: 'proposal-1',
            createdAt: '2026-08-17T00:00:00.000Z',
          },
        ] as ArticleAiMessage[],
        pendingProposal: null,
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

    expect(wrapper.findAll('.message-item .message-meta strong')).toHaveLength(0)
    expect(wrapper.text()).toContain('修改开头')
    expect(wrapper.text()).toContain('已生成 1 个变化块，请审阅。')
  })
})
