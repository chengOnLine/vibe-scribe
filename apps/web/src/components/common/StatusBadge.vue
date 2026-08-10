<script setup lang="ts">
import { computed } from 'vue'
import { NTag } from 'naive-ui'

type TagType = 'default' | 'primary' | 'info' | 'success' | 'warning' | 'error'

const props = defineProps<{ status: string }>()

const labelMap: Record<string, string> = {
  idea: '灵感',
  ready_to_draft: '待起稿',
  draft: '草稿',
  completed: '已完成',
  archived: '已归档',
  active: '启用',
  disabled: '停用',
  draft_: '草稿',
  pending_review: '待处理',
  success: '成功',
  failed: '失败',
  skipped: '跳过',
}

const typeMap: Record<string, TagType> = {
  idea: 'default',
  ready_to_draft: 'warning',
  draft: 'info',
  completed: 'success',
  archived: 'default',
  active: 'success',
  disabled: 'default',
  draft_: 'warning',
  success: 'success',
  failed: 'error',
  skipped: 'warning',
}

const display = computed(() => labelMap[props.status] ?? props.status)
const tagType = computed<TagType>(
  () => typeMap[props.status] ?? 'default',
)
</script>

<template>
  <n-tag :type="tagType" size="small" round>{{ display }}</n-tag>
</template>
