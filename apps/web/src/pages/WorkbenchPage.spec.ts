import { defineComponent, h, nextTick, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import WorkbenchPage from './WorkbenchPage.vue'
import { workbenchApi } from '@/services/workbench.api'

const mocks = vi.hoisted(() => ({
  message: {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
  },
  router: { replace: vi.fn() },
  route: { params: { articleId: 'article-1' } },
}))

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => mocks.router,
}))

vi.mock('naive-ui', async () => {
  const actual = await vi.importActual<typeof import('naive-ui')>('naive-ui')
  return { ...actual, useMessage: () => mocks.message }
})

vi.mock('@/services/workbench.api', () => ({
  workbenchApi: {
    get: vi.fn(),
    getAssistant: vi.fn(),
    save: vi.fn(),
    createRewriteProposal: vi.fn(),
  },
}))

vi.mock('@/services/article.api', () => ({
  articleApi: { archive: vi.fn(), restore: vi.fn() },
}))

vi.mock('@/services/config.api', () => ({
  modelApi: { list: vi.fn().mockResolvedValue({ data: { items: [], total: 0 } }) },
  styleApi: { list: vi.fn().mockResolvedValue({ data: { items: [], total: 0 } }) },
}))

vi.mock('@/services/material.api', () => ({
  uploadApi: { upload: vi.fn() },
}))

vi.mock('@/composables/useWorkbenchAutosave', () => ({
  useWorkbenchAutosave: () => ({
    status: ref('idle'),
    schedule: vi.fn(),
    flush: vi.fn().mockResolvedValue(undefined),
    cancel: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
  }),
}))

const AssistantStub = defineComponent({
  name: 'AiAssistantPanel',
  props: [
    'messages',
    'pendingProposal',
    'loading',
    'pendingInstruction',
    'failureMessage',
  ],
  emits: ['send', 'stop'],
  setup(_, { emit }) {
    return () => h('div', {
      'data-testid': 'assistant',
      onSend: (event: string) => emit('send', event),
      onStop: () => emit('stop'),
    })
  },
})

const simpleStub = (name: string) => defineComponent({
  name,
  setup(_, { slots }) {
    return () => h('div', slots.default?.())
  },
})

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve
    reject = promiseReject
  })
  return { promise, resolve, reject }
}

async function flushAsync() {
  for (let index = 0; index < 6; index += 1) await Promise.resolve()
  await nextTick()
}

function createWorkbenchResponse() {
  return {
    data: {
      article: {
        id: 'article-1',
        title: '测试文章',
        body: '正文',
        summary: null,
        tags: [],
        styleId: null,
        status: 'draft',
        updatedAt: '2026-08-18T00:00:00.000Z',
      },
      referencedMaterials: [],
      coverImages: [],
      variants: [],
    },
  }
}

const initialAssistant = () => ({ data: { messages: [], pendingProposal: null } })

async function mountPage() {
  vi.mocked(workbenchApi.get).mockResolvedValue(createWorkbenchResponse() as never)
  const wrapper = mount(WorkbenchPage, {
    global: {
      stubs: {
        NSpin: { template: '<div />' },
        WorkbenchHeader: simpleStub('WorkbenchHeader'),
        ArticleSettingsPanel: simpleStub('ArticleSettingsPanel'),
        MarkdownWorkspace: simpleStub('MarkdownWorkspace'),
        RewriteReviewPane: simpleStub('RewriteReviewPane'),
        MaterialCitationModal: simpleStub('MaterialCitationModal'),
        CoverImageLibraryModal: simpleStub('CoverImageLibraryModal'),
        AiAssistantPanel: AssistantStub,
      },
    },
  })
  await flushAsync()
  return wrapper
}

function assistantOf(wrapper: VueWrapper) {
  return wrapper.getComponent(AssistantStub)
}

describe('WorkbenchPage assistant request lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(workbenchApi.getAssistant).mockResolvedValue(initialAssistant() as never)
    vi.stubGlobal('crypto', {
      subtle: { digest: vi.fn().mockResolvedValue(new ArrayBuffer(32)) },
    })
  })

  it('reloads assistant state after rewrite failure', async () => {
    const failedMessage = {
      id: 'failed-1',
      role: 'assistant',
      content: '本次改稿失败',
      status: 'failed',
      errorMessage: '模型调用失败',
      createdAt: '2026-08-18T00:00:00.000Z',
    }
    vi.mocked(workbenchApi.createRewriteProposal).mockRejectedValue(new Error('模型调用失败'))
    const wrapper = await mountPage()
    vi.mocked(workbenchApi.getAssistant).mockResolvedValueOnce({
      data: { messages: [failedMessage], pendingProposal: null },
    } as never)
    assistantOf(wrapper).vm.$emit('send', '优化开头')
    await flushAsync()

    expect(workbenchApi.getAssistant).toHaveBeenCalledTimes(2)
    expect(assistantOf(wrapper).props('messages')).toContainEqual(failedMessage)
  })

  it('does not send a second request while the first request is loading', async () => {
    const deferred = createDeferred<unknown>()
    vi.mocked(workbenchApi.createRewriteProposal).mockReturnValue(deferred.promise as never)

    const wrapper = await mountPage()
    assistantOf(wrapper).vm.$emit('send', '第一次')
    await flushAsync()
    assistantOf(wrapper).vm.$emit('send', '第二次')
    await flushAsync()

    expect(workbenchApi.createRewriteProposal).toHaveBeenCalledTimes(1)
    deferred.resolve({ data: { id: 'proposal-1', diffBlocks: [] } })
  })

  it('aborts the active request and ignores its late result', async () => {
    const deferred = createDeferred<unknown>()
    vi.mocked(workbenchApi.createRewriteProposal).mockReturnValue(deferred.promise as never)

    const wrapper = await mountPage()
    assistantOf(wrapper).vm.$emit('send', '停止我')
    await flushAsync()
    const requestConfig = vi.mocked(workbenchApi.createRewriteProposal).mock.calls[0]?.[2]

    assistantOf(wrapper).vm.$emit('stop')
    await flushAsync()
    deferred.resolve({ data: { id: 'late-proposal', diffBlocks: [] } })
    await flushAsync()

    expect(requestConfig?.signal?.aborted).toBe(true)
    expect(assistantOf(wrapper).props('pendingProposal')).toBeNull()
    expect(assistantOf(wrapper).props('loading')).toBe(false)
  })
})
