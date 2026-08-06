<script setup lang="ts">
import { NPagination } from 'naive-ui'

defineProps<{
  page: number
  pageSize: number
  total: number
}>()
const emit = defineEmits<{ 'update:page': [number] }>()
</script>

<template>
  <div v-if="total > 0" class="pagination-bar">
    <span class="total">共 {{ total }} 条</span>
    <n-pagination
      :page="page"
      :page-size="pageSize"
      :item-count="total"
      @update:page="(p: number) => emit('update:page', p)"
    />
  </div>
</template>

<style scoped>
.pagination-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 16px;
}
.total {
  font-size: 12px;
  color: var(--vs-text-secondary);
}
</style>
