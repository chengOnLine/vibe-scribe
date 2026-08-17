import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AiDraftModal from './AiDraftModal.vue'
import { modelApi, styleApi } from '@/services/config.api'
import { workbenchApi } from '@/services/workbench.api'

vi.mock('naive-ui', async () => {
  const actual = await vi.importActual<typeof import('naive-ui')>('naive-ui')
  return { ...actual, useMessage: () => ({ success: vi.fn(), error: vi.fn() }) }
})

vi.mock('@/services/config.api', () => ({
  modelApi: { list: vi.fn() },
  styleApi: { list: vi.fn() },
}))

vi.mock('@/services/workbench.api', () => ({
  workbenchApi: { createAiDraft: vi.fn() },
}))

async function flushAsync() {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

const stubs = {
  'n-modal': { template: '<div><slot /></div>' },
  'n-spin': { template: '<div><slot /></div>' },
  'n-select': {
    props: ['value', 'options', 'disabled'],
    emits: ['update:value'],
    template:
      '<select :value="value" :disabled="disabled" @change="$emit(\'update:value\', $event.target.value)"><option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option></select>',
  },
  'n-input': { template: '<textarea />' },
  'n-button': {
    props: ['disabled', 'loading'],
    template: '<button :disabled="disabled"><slot /></button>',
  },
  'n-tag': { template: '<span><slot /></span>' },
  'n-empty': { template: '<div><slot /></div>' },
}

describe('AiDraftModal', () => {
  beforeEach(() => {
    vi.mocked(styleApi.list).mockResolvedValue({
      data: { items: [{ id: 'style-1', name: '简洁', status: 'active' }], total: 1 },
    } as never)
    vi.mocked(modelApi.list).mockResolvedValue({
      data: {
        items: [
          { id: 'model-1', name: '起稿模型', modelId: 'writer', status: 'active', purposes: ['generate_draft'] },
          { id: 'model-2', name: '改写模型', modelId: 'rewriter', status: 'active', purposes: ['rewrite'] },
        ],
        total: 2,
      },
    } as never)
    vi.mocked(workbenchApi.createAiDraft).mockResolvedValue({
      data: { articleId: 'article-1', materialIds: ['material-1'], generationTraceId: 'trace-1', degraded: false },
    } as never)
  })

  it('opens with active style and draft-capable model, then submits selected source', async () => {
    const wrapper = mount(AiDraftModal, {
      props: {
        show: false,
        recommendationId: 'opp-1',
        sourceLabel: '推荐：AI 工作流',
      },
      global: { stubs },
    })

    await wrapper.setProps({ show: true })
    await flushAsync()

    expect(styleApi.list).toHaveBeenCalledWith({ page: 1, pageSize: 100, status: 'active' })
    expect(modelApi.list).toHaveBeenCalledWith({ page: 1, pageSize: 100, status: 'active' })
    await (wrapper.vm as unknown as { submit: () => Promise<void> }).submit()
    await flushAsync()

    expect(workbenchApi.createAiDraft).toHaveBeenCalledWith({
      recommendationId: 'opp-1',
      styleId: 'style-1',
      modelId: 'model-1',
    })
    expect(wrapper.emitted('created')?.[0]).toEqual([{ articleId: 'article-1' }])
  })
})
