<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NButton } from 'naive-ui'

/**
 * 统一分页组件：
 * - v-model:page / v-model:pageSize 双向绑定
 * - 显示总条数、每页条数选择、上一页/下一页、输入页码跳转
 * - 页大小变化自动回到第 1 页；页码越界自动钳制
 */
const props = withDefaults(
  defineProps<{
    page: number
    pageSize: number
    total: number
    pageSizes?: number[]
  }>(),
  { pageSizes: () => [12, 20, 50, 100] },
)
const emit = defineEmits<{
  'update:page': [number]
  'update:pageSize': [number]
}>()

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))

const jump = ref(props.page)
watch(
  () => props.page,
  (v) => (jump.value = v),
)

function goPage(p: number) {
  const clamped = Math.min(Math.max(1, Math.round(p)), totalPages.value)
  jump.value = clamped
  if (clamped === props.page) return
  emit('update:page', clamped)
}

function onSizeChange(e: Event) {
  const size = Number((e.target as HTMLSelectElement).value)
  if (size === props.pageSize) return
  emit('update:pageSize', size)
  if (props.page !== 1) emit('update:page', 1)
}
</script>

<template>
  <div class="pagination-bar">
    <span class="pager-total">共 {{ total }} 条</span>

    <span class="pager-size">
      每页
      <select :value="pageSize" class="pager-select" @change="onSizeChange">
        <option v-for="s in pageSizes" :key="s" :value="s">{{ s }}</option>
      </select>
      条
    </span>

    <div class="pager-nav">
      <n-button class="btn-outline" size="small" :disabled="page <= 1" @click="goPage(page - 1)">
        上一页
      </n-button>
      <span class="pager-badge">
        <input
          v-model.number="jump"
          class="pager-input"
          type="number"
          min="1"
          :max="totalPages"
          @keydown.enter="goPage(jump)"
          @blur="jump = page"
        />
        / {{ totalPages }} 页
      </span>
      <n-button
        class="btn-outline"
        size="small"
        :disabled="page >= totalPages"
        @click="goPage(page + 1)"
      >
        下一页
      </n-button>
    </div>
  </div>
</template>

<style scoped>
.pagination-bar {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.pager-total {
  font-size: 12px;
  color: var(--vs-text-secondary);
  white-space: nowrap;
}

/* 每页条数选择 */
.pager-size {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--vs-text-secondary);
  white-space: nowrap;
}

.pager-select {
  height: 28px;
  padding: 0 6px;
  background: #fff;
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius);
  color: var(--vs-text);
  font-size: 12px;
  cursor: pointer;
  outline: none;
}
.pager-select:hover {
  border-color: var(--vs-primary);
}

/* 页码跳转 */
.pager-nav {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pager-badge {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 9px;
  background: var(--vs-chip-bg);
  border: 1px solid var(--vs-border-light);
  border-radius: 999px;
  font-size: 12px;
  color: var(--vs-chip-text);
  white-space: nowrap;
}

.pager-input {
  width: 38px;
  height: 20px;
  margin-right: 4px;
  padding: 0 4px;
  border: 1px solid var(--vs-border);
  border-radius: 4px;
  background: #fff;
  text-align: center;
  font-size: 12px;
  color: var(--vs-text);
  outline: none;
}
.pager-input:focus {
  border-color: var(--vs-primary);
}

/* 隐藏 number 输入框的上下箭头，保持视觉统一 */
.pager-input::-webkit-outer-spin-button,
.pager-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.pager-input[type='number'] {
  -moz-appearance: textfield;
  appearance: textfield;
}

:deep(.btn-outline.n-button) {
  background: #fff;
  border: 1px solid var(--vs-border);
  color: var(--vs-text);
  border-radius: var(--vs-radius);
}
:deep(.btn-outline.n-button:hover) {
  border-color: var(--vs-primary);
  color: var(--vs-primary);
}
</style>
