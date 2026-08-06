<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NCard,
  NCheckbox,
  NEmpty,
  NInput,
  NModal,
  NSelect,
  NSpace,
  NSpin,
  NTag,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import ViewToggle from '@/components/common/ViewToggle.vue'
import PaginationBar from '@/components/common/PaginationBar.vue'
import { hotspotApi } from '@/services/hotspot.api'
import type { Hotspot } from '@vibe-scribe/shared'

const message = useMessage()
const items = ref<Hotspot[]>([])
const loading = ref(false)
const total = ref(0)
const viewMode = ref<'grid' | 'list'>('grid')
const selectedIds = ref<string[]>([])
const detailVisible = ref(false)
const detail = ref<Hotspot | null>(null)

const query = reactive({ page: 1, pageSize: 12, keyword: '', sourceId: undefined as string | undefined, sort: 'heat_desc' as string })

async function fetchList() {
  loading.value = true
  try {
    const params: Record<string, unknown> = { page: query.page, pageSize: query.pageSize }
    if (query.keyword) params.keyword = query.keyword
    if (query.sourceId) params.sourceId = query.sourceId
    if (query.sort) params.sort = query.sort
    const res = await hotspotApi.list(params)
    const data = res.data as { items: Hotspot[]; total: number }
    items.value = data.items
    total.value = data.total
  } finally {
    loading.value = false
  }
}

function search() {
  query.page = 1
  fetchList()
}

const collecting = ref(false)

async function collect() {
  collecting.value = true
  try {
    const res = await hotspotApi.collect({ keyword: query.keyword || undefined })
    const data = res.data as { collectedCount: number; skippedCount: number }
    message.success(`采集完成：新增 ${data.collectedCount} 条，跳过 ${data.skippedCount} 条重复`)
    query.page = 1
    fetchList()
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    collecting.value = false
  }
}

function toggleSelected(id: string) {
  const idx = selectedIds.value.indexOf(id)
  if (idx >= 0) selectedIds.value.splice(idx, 1)
  else selectedIds.value.push(id)
}

async function openDetail(hotspot: Hotspot) {
  try {
    const res = await hotspotApi.detail(hotspot.id)
    detail.value = res.data
  } catch {
    detail.value = hotspot
  }
  detailVisible.value = true
}

async function convertSelected() {
  if (!selectedIds.value.length) return message.warning('请先选择热点')
  const res = await hotspotApi.convertToMaterials(selectedIds.value)
  message.success(`已转为素材（${(res.data as { materialIds: string[] }).materialIds.length} 个）`)
  selectedIds.value = []
  fetchList()
}

async function citeSelected() {
  if (!selectedIds.value.length) return message.warning('请先选择热点')
  const res = await hotspotApi.citeToWorkbench(selectedIds.value)
  const data = res.data as { articleId: string }
  message.success('已引用到工作台')
  window.location.href = `/workbench/${data.articleId}`
}

onMounted(fetchList)
</script>

<template>
  <MainLayout>
    <ModuleHeader index="04" title="热点雷达" description="搜索与发现文章类热点，选择后带入创作" />

    <n-space class="toolbar" align="center" :wrap="true">
      <n-input v-model:value="query.keyword" placeholder="搜索标题 / 摘要 / 关键词" clearable style="width: 240px" @keydown.enter="search" />
      <n-select
        v-model:value="query.sort"
        :options="[
          { label: '热度优先', value: 'heat_desc' },
          { label: '最新优先', value: 'latest' },
        ]"
        style="width: 130px"
        @update:value="search"
      />
      <view-toggle v-model:model-value="viewMode" />
      <n-button size="small" @click="search">搜索</n-button>
      <n-button size="small" type="primary" :loading="collecting" @click="collect">
        采集热点
      </n-button>
      <span class="selected-count">已选择 {{ selectedIds.length }} 个热点</span>
    </n-space>

    <n-space class="action-bar">
      <n-button type="primary" size="small" :disabled="!selectedIds.length" @click="convertSelected">转为素材</n-button>
      <n-button type="primary" size="small" :disabled="!selectedIds.length" @click="citeSelected">引用到工作台</n-button>
    </n-space>

    <n-spin :show="loading">
      <n-empty v-if="!items.length && !loading" description="暂无热点，请调整搜索条件" />
      <div v-else :class="['hotspot-grid', viewMode === 'list' ? 'is-list' : '']">
        <n-card
          v-for="item in items"
          :key="item.id"
          size="small"
          class="hotspot-card"
          :class="{ 'is-selected': selectedIds.includes(item.id) }"
        >
          <div class="card-head">
            <n-checkbox :checked="selectedIds.includes(item.id)" @update:checked="() => toggleSelected(item.id)" />
            <div class="card-main" @click="openDetail(item)">
              <div class="card-title">{{ item.title }}</div>
              <p v-if="item.summary" class="card-desc">{{ item.summary }}</p>
              <div class="card-meta">
                <span>来源：{{ item.sourceName || '未知' }}</span>
                <span v-if="item.collectedAt">{{ item.collectedAt.slice(0, 10) }}</span>
                <n-tag v-if="item.heatScore != null" size="tiny" :type="item.heatScore >= 80 ? 'error' : 'warning'">
                  热度 {{ item.heatScore }}
                </n-tag>
                <n-tag v-if="item.materialId" size="tiny" type="success">已转素材</n-tag>
              </div>
              <div v-if="item.keywords?.length" class="keyword-row">
                <n-tag v-for="k in item.keywords.slice(0, 4)" :key="k" size="tiny" bordered>{{ k }}</n-tag>
              </div>
            </div>
          </div>
        </n-card>
      </div>
    </n-spin>

    <pagination-bar :page="query.page" :page-size="query.pageSize" :total="total" @update:page="(p: number) => { query.page = p; fetchList() }" />

    <n-modal v-model:show="detailVisible" preset="card" :title="detail?.title ?? '热点详情'" style="width: 560px">
      <div v-if="detail" class="detail-body">
        <div class="card-meta">
          <span>来源：{{ detail.sourceName || '未知' }}</span>
          <span v-if="detail.collectedAt">采集时间：{{ detail.collectedAt }}</span>
          <n-tag v-if="detail.heatScore != null" size="tiny" :type="detail.heatScore >= 80 ? 'error' : 'warning'">热度 {{ detail.heatScore }}</n-tag>
        </div>
        <p class="detail-summary">{{ detail.summary || '暂无摘要' }}</p>
        <div v-if="detail.body" class="detail-body-text">{{ detail.body }}</div>
        <div v-if="detail.keywords?.length" class="keyword-row">
          <n-tag v-for="k in detail.keywords" :key="k" size="tiny" bordered>{{ k }}</n-tag>
        </div>
      </div>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="detailVisible = false">关闭</n-button>
        </div>
      </template>
    </n-modal>
  </MainLayout>
</template>

<style scoped>
.toolbar { margin-bottom: 12px; }
.action-bar { margin-bottom: 16px; }
.selected-count { font-size: 13px; color: var(--vs-text-secondary); }
.hotspot-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px; }
.hotspot-grid.is-list { grid-template-columns: 1fr; }
.hotspot-card.is-selected { border-color: var(--vs-primary); box-shadow: 0 0 0 1px var(--vs-primary); }
.card-head { display: flex; gap: 10px; align-items: flex-start; }
.card-main { flex: 1; cursor: pointer; }
.card-title { font-weight: 600; margin-bottom: 4px; }
.card-desc { font-size: 12px; color: var(--vs-text-secondary); margin-bottom: 6px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.card-meta { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--vs-text-secondary); flex-wrap: wrap; }
.keyword-row { display: flex; gap: 4px; margin-top: 8px; flex-wrap: wrap; }
.detail-body { display: flex; flex-direction: column; gap: 10px; }
.detail-summary { font-size: 14px; }
.detail-body-text { font-size: 13px; color: var(--vs-text-secondary); line-height: 1.7; white-space: pre-wrap; }
.modal-footer { display: flex; justify-content: flex-end; }
</style>
