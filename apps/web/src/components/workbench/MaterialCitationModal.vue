<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  NButton,
  NCheckbox,
  NCheckboxGroup,
  NInput,
  NModal,
  NPagination,
  NSpin,
} from 'naive-ui'
import { materialApi } from '@/services/material.api'
import type { Material } from '@vibe-scribe/shared'

const props = defineProps<{
  show: boolean
  referencedIds: string[]
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  confirm: [materialIds: string[]]
}>()

const loading = ref(false)
const loaded = ref(false)
const keyword = ref('')
const page = ref(1)
const total = ref(0)
const items = ref<Material[]>([])
const selected = ref<string[]>([])

async function load() {
  loading.value = true
  try {
    const response = await materialApi.list({
      page: page.value,
      pageSize: 20,
      keyword: keyword.value || undefined,
    })
    const data = response.data as { items: Material[]; total: number }
    items.value = data.items
    total.value = data.total
    loaded.value = true
  } finally {
    loading.value = false
  }
}

function close() {
  emit('update:show', false)
}

function search() {
  page.value = 1
  void load()
}

function confirm() {
  emit('confirm', [...selected.value])
}

watch(
  () => props.show,
  (show) => {
    if (!show) return
    selected.value = [...props.referencedIds]
    if (!loaded.value) void load()
  },
)

watch(page, () => {
  if (props.show) void load()
})
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    title="从素材库引用"
    class="material-citation-modal"
    @update:show="emit('update:show', $event)"
  >
    <div class="citation-toolbar">
      <n-input
        v-model:value="keyword"
        clearable
        placeholder="搜索素材标题、关键词"
        @keyup.enter="search"
      />
      <n-button @click="search">搜索</n-button>
    </div>

    <n-spin :show="loading">
      <n-checkbox-group v-model:value="selected">
        <div class="material-list">
          <label v-for="material in items" :key="material.id" class="material-option">
            <n-checkbox :value="material.id" />
            <span class="material-main">
              <span class="material-title">{{ material.title }}</span>
              <span class="material-meta">
                {{ material.type === 'media_pack' ? '媒体包' : '文章素材' }}
                <template v-if="material.keywords?.length"> · {{ material.keywords.slice(0, 3).join(' / ') }}</template>
              </span>
              <span v-if="material.aiSummary || material.description" class="material-summary">
                {{ material.aiSummary || material.description }}
              </span>
            </span>
          </label>

          <div v-if="!loading && !items.length" class="empty-state">暂无匹配素材</div>
        </div>
      </n-checkbox-group>
    </n-spin>

    <div class="citation-footer">
      <span class="selected-count">已选 {{ selected.length }} 条</span>
      <n-pagination v-model:page="page" :page-size="20" :item-count="total" size="small" />
      <div class="footer-actions">
        <n-button @click="close">取消</n-button>
        <n-button type="primary" @click="confirm">确认引用</n-button>
      </div>
    </div>
  </n-modal>
</template>

<style scoped>
:global(.material-citation-modal) {
  width: min(760px, calc(100vw - 32px));
}

.citation-toolbar {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 10px;
  margin-bottom: 14px;
}

.material-list {
  min-height: 260px;
  max-height: 48vh;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-right: 4px;
}

.material-option {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
  align-items: flex-start;
  padding: 12px;
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius);
  background: #fff;
  cursor: pointer;
}

.material-option:hover {
  border-color: var(--vs-primary-soft-border);
  background: var(--vs-primary-soft);
}

.material-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.material-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--vs-text);
}

.material-meta,
.material-summary,
.selected-count,
.empty-state {
  font-size: 12px;
  color: var(--vs-text-secondary);
}

.material-summary {
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.empty-state {
  padding: 48px 0;
  text-align: center;
}

.citation-footer {
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 12px;
  align-items: center;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--vs-border);
}

.footer-actions {
  display: flex;
  gap: 8px;
}

@media (max-width: 700px) {
  .citation-footer {
    grid-template-columns: 1fr;
  }

  .footer-actions {
    justify-content: flex-end;
  }
}
</style>
