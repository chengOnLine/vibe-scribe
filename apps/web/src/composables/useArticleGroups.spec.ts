import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useArticleGroups } from './useArticleGroups'
import { articleApi } from '@/services/article.api'

vi.mock('@/services/article.api', () => ({
  articleApi: {
    listGroups: vi.fn(),
    createGroup: vi.fn(),
    updateGroup: vi.fn(),
    deleteGroup: vi.fn(),
  },
}))

const groups = [
  { id: 'g-1', name: '选题储备', color: null, createdAt: '2026-08-01T00:00:00Z', updatedAt: '2026-08-01T00:00:00Z', articleCount: 3 },
  { id: 'g-2', name: '待发布', color: '#4d7c6f', createdAt: '2026-08-02T00:00:00Z', updatedAt: '2026-08-02T00:00:00Z', articleCount: 0 },
]

describe('useArticleGroups', () => {
  beforeEach(() => {
    vi.mocked(articleApi.listGroups).mockResolvedValue({ data: groups } as any)
  })

  it('loadGroups 加载分组并暴露选中状态', async () => {
    const { groups: loaded, loading, selectedGroupId, loadGroups } = useArticleGroups()
    await loadGroups()
    expect(loaded.value).toHaveLength(2)
    expect(loading.value).toBe(false)
    expect(selectedGroupId.value).toBeNull()
  })

  it('selectGroup 切换选中，重复点击取消', async () => {
    const { selectGroup, selectedGroupId } = useArticleGroups()
    selectGroup('g-1')
    expect(selectedGroupId.value).toBe('g-1')
    selectGroup('g-1')
    expect(selectedGroupId.value).toBeNull()
  })

  it('submitGroup 编辑态调 update，新增态调 create，成功后刷新列表', async () => {
    vi.mocked(articleApi.createGroup).mockResolvedValue({ data: { id: 'g-3' } } as any)
    vi.mocked(articleApi.updateGroup).mockResolvedValue({ data: { id: 'g-1' } } as any)
    const { submitGroup, openCreate, openEdit, groups } = useArticleGroups()

    openCreate()
    await submitGroup({ name: '新分组' })
    expect(articleApi.createGroup).toHaveBeenCalledWith({ name: '新分组' })

    openEdit(groups.value[0])
    await submitGroup({ name: '改名' })
    expect(articleApi.updateGroup).toHaveBeenCalledWith('g-1', { name: '改名' })
  })

  it('removeGroup 删除选中分组后清空选中并刷新', async () => {
    vi.mocked(articleApi.deleteGroup).mockResolvedValue({ data: { deleted: true } } as any)
    const { selectGroup, removeGroup, selectedGroupId } = useArticleGroups()
    selectGroup('g-1')
    await removeGroup({ id: 'g-1', name: '选题储备' } as any)
    expect(articleApi.deleteGroup).toHaveBeenCalledWith('g-1')
    expect(selectedGroupId.value).toBeNull()
  })
})
