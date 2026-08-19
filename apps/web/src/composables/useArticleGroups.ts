import { onMounted, ref } from 'vue'
import type { ArticleGroup, ArticleGroupPayload } from '@vibe-scribe/shared'
import { articleApi } from '@/services/article.api'

/**
 * 文章分组状态管理：
 * groups 列表加载、选中、新建/编辑/删除（删除选中分组后回退"全部"）。
 */
export function useArticleGroups() {
  const groups = ref<ArticleGroup[]>([])
  const loading = ref(false)
  const selectedGroupId = ref<string | null>(null)
  const modalVisible = ref(false)
  const editingGroup = ref<ArticleGroup | null>(null)
  const saving = ref(false)

  async function loadGroups() {
    loading.value = true
    try {
      const res = await articleApi.listGroups()
      groups.value = res.data
    } finally {
      loading.value = false
    }
  }

  function openCreate() {
    editingGroup.value = null
    modalVisible.value = true
  }

  function openEdit(group: ArticleGroup) {
    editingGroup.value = group
    modalVisible.value = true
  }

  async function submitGroup(payload: ArticleGroupPayload) {
    saving.value = true
    try {
      if (editingGroup.value) {
        await articleApi.updateGroup(editingGroup.value.id, payload)
      } else {
        await articleApi.createGroup(payload)
      }
      modalVisible.value = false
      await loadGroups()
    } finally {
      saving.value = false
    }
  }

  async function removeGroup(group: ArticleGroup) {
    await articleApi.deleteGroup(group.id)
    if (selectedGroupId.value === group.id) selectedGroupId.value = null
    await loadGroups()
  }

  /** 点击分组：再次点击已选分组则取消选中（回"全部"） */
  function selectGroup(id: string | null) {
    selectedGroupId.value = selectedGroupId.value === id ? null : id
  }

  onMounted(loadGroups)

  return {
    groups,
    loading,
    selectedGroupId,
    modalVisible,
    editingGroup,
    saving,
    loadGroups,
    openCreate,
    openEdit,
    submitGroup,
    removeGroup,
    selectGroup,
  }
}
