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

function mountPanel(overrides: Record<string, unknown> = {}) {
  return mount(AiAssistantPanel, {
    props: {
      messages: [] as ArticleAiMessage[],
      pendingProposal: null,
      referencedMaterials: [] as ArticleMaterialView[],
      styles: [] as StyleProfile[],
      models: [] as ModelConfig[],
      selectedStyleId: null,
      selectedModelId: null,
      collapsed: false,
      archived: false,
      loading: false,
      pendingInstruction: null,
      failureMessage: null,
      ...overrides,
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
}

describe('AiAssistantPanel', () => {
  it('removes the assistant description and toggles context details', async () => {
    const wrapper = mountPanel()

    expect(wrapper.text()).not.toContain('结合素材、风格和模型')
    expect(wrapper.find('.context-details').exists()).toBe(true)

    await wrapper.get('button.context-toggle').trigger('click')

    expect(wrapper.find('.context-details').exists()).toBe(false)
    expect(wrapper.get('button.context-toggle').attributes('aria-expanded')).toBe('false')
  })

  it('uses compact icon controls for panel and context expansion', async () => {
    const wrapper = mountPanel()

    expect(wrapper.find('.assistant-header').text()).not.toContain('收起 AI 助手')
    expect(wrapper.get('.assistant-header [title="收起 AI 助手"]').attributes('aria-label')).toBe('收起 AI 助手')
    expect(wrapper.get('button.context-toggle').text()).not.toMatch(/展开|收起/)

    await wrapper.setProps({ collapsed: true })

    expect(wrapper.find('.rail-text').exists()).toBe(false)
    expect(wrapper.get('.assistant-rail').attributes('aria-label')).toBe('展开 AI 助手')
  })

  it('uses double chevrons and a plus-only add-material control', async () => {
    const wrapper = mountPanel()

    expect(wrapper.get('.assistant-header .chevron-icon').text()).toBe('»')
    expect(wrapper.get('button.context-toggle .chevron-icon').text()).toBe('«')
    expect(wrapper.get('[title="添加素材"]').text().trim()).toBe('+')
    expect(wrapper.get('[title="添加素材"]').attributes('aria-label')).toBe('添加素材')

    await wrapper.setProps({ collapsed: true })

    expect(wrapper.get('.assistant-rail .chevron-icon').text()).toBe('«')
  })

  it('keeps long material labels inside a truncated chip', () => {
    const wrapper = mountPanel({
      referencedMaterials: [
        {
          materialId: 'material-1',
          title: '这是一条非常长的素材标题，用来验证窄栏中的文字不会溢出',
          summary: '摘要',
        },
      ],
    })

    const chip = wrapper.get('.material-chip')
    expect(chip.classes()).toContain('material-chip--truncate')
    expect(chip.get('.chip-title').attributes('title')).toContain('非常长的素材标题')
  })

  it('marks both selectors as width-contained controls', () => {
    const wrapper = mountPanel()

    expect(wrapper.findAll('.selector-control')).toHaveLength(2)
  })

  it('shows a pending user message, waiting animation, and stop control while loading', async () => {
    const wrapper = mountPanel({ loading: true, pendingInstruction: '优化开头' })

    expect(wrapper.find('.pending-user-message').text()).toContain('优化开头')
    expect(wrapper.find('.waiting-message').text()).toContain('AI 正在分析素材')
    expect(wrapper.find('.waiting-dots').exists()).toBe(true)
    expect(wrapper.get('textarea').attributes('disabled')).toBeDefined()

    await wrapper.get('button.stop-button').trigger('click')

    expect(wrapper.emitted('stop')).toHaveLength(1)
  })

  it('shows an icon-led failure message', () => {
    const wrapper = mountPanel({
      failureMessage: {
        content: '本次改稿失败',
        errorMessage: '模型调用失败',
      },
    })

    expect(wrapper.find('.failure-icon').exists()).toBe(true)
    expect(wrapper.text()).toContain('模型调用失败')
  })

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
