import { reactive, ref } from 'vue'
import type { PageResult } from '@vibe-scribe/shared'

export interface CrudApi<T, P> {
  list: (query: Record<string, unknown>) => Promise<{ data: PageResult<T> }>
  create: (payload: P) => Promise<{ data: T }>
  update: (id: string, payload: Partial<P>) => Promise<{ data: T }>
  remove: (id: string) => Promise<{ data: { deleted: boolean } }>
  enable?: (id: string) => Promise<{ data: T }>
  disable?: (id: string) => Promise<{ data: T }>
}

type ModuleQuery = {
  page: number
  pageSize: number
  keyword: string
  status?: string
} & Record<string, string | undefined>

/**
 * 配置类模块通用组合式函数：
 * 列表/关键词/状态筛选/分页/视图切换/弹窗增改/删除（含末页回退）/启停
 * extra：额外的筛选字段（如 type）
 */
export function useConfigModule<T extends { id: string; status: string }, P>(
  api: CrudApi<T, P>,
  defaultStatus?: string,
  extra: Record<string, string | undefined> = {},
) {
  const items = ref<T[]>([])
  const loading = ref(false)
  const total = ref(0)
  const viewMode = ref<'grid' | 'list'>('list')
  const modalVisible = ref(false)
  const editingId = ref<string | null>(null)
  const query = reactive<ModuleQuery>({
    page: 1,
    pageSize: 12,
    keyword: '',
    status: defaultStatus ?? undefined,
    ...extra,
  } as ModuleQuery)

  async function fetchList() {
    loading.value = true
    try {
      const params: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== '' && v !== null) params[k] = v
      }
      const res = await api.list(params)
      items.value = res.data.items
      total.value = res.data.total
    } finally {
      loading.value = false
    }
  }

  function search() {
    query.page = 1
    fetchList()
  }

  function openCreate() {
    editingId.value = null
    modalVisible.value = true
  }

  function openEdit(id: string) {
    editingId.value = id
    modalVisible.value = true
  }

  async function submit(payload: P) {
    if (editingId.value) {
      await api.update(editingId.value, payload)
    } else {
      await api.create(payload)
    }
    modalVisible.value = false
    await fetchList()
  }

  async function removeItem(id: string) {
    await api.remove(id)
    if (items.value.length === 1 && query.page > 1) {
      query.page -= 1
    }
    await fetchList()
  }

  async function toggleStatus(item: T) {
    if (item.status === 'active') {
      await api.disable?.(item.id)
    } else {
      await api.enable?.(item.id)
    }
    await fetchList()
  }

  return reactive({
    items,
    loading,
    total,
    viewMode,
    modalVisible,
    editingId,
    query,
    fetchList,
    search,
    openCreate,
    openEdit,
    submit,
    removeItem,
    toggleStatus,
  })
}
