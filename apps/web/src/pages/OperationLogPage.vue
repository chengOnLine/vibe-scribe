<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { NButton, NEmpty, NInput, NModal, NSelect, NSpin, NTag } from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import PaginationBar from '@/components/common/PaginationBar.vue'
import { operationLogApi } from '@/services/operation-log.api'
import {
  operationActionLabel,
  operationActorLabel,
  operationActorTagType,
  operationModuleLabel,
  operationResultLabel,
  operationResultTagType,
  safeStringify,
} from '@/utils/operationLog'
import type {
  OperationLogDetail,
  OperationLogFacets,
  OperationLogListItem,
  OperationLogQuery,
} from '@vibe-scribe/shared'
import { requestContextValue } from '@/utils/scheduledTask'

const message = useMessage()

const query = reactive<OperationLogQuery>({
  page: 1,
  pageSize: 20,
})

const items = ref<OperationLogListItem[]>([])
const total = ref(0)
const loading = ref(false)
const facets = ref<OperationLogFacets | null>(null)

/** 详情弹窗 */
const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<OperationLogDetail | null>(null)

/** ISO 时间格式化为 YYYY-MM-DD HH:mm:ss */
function formatDateTime(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  )
}

function durationLabel(ms?: number | null): string {
  return ms === null || ms === undefined ? '—' : `${ms}ms`
}

function targetLabel(item: OperationLogListItem): string {
  if (item.targetTitle) return item.targetTitle
  if (item.targetType) {
    return item.targetId ? `${item.targetType} · ${item.targetId}` : item.targetType
  }
  return '—'
}

/** facets 未加载时（null）回退为 undefined，命中工具函数默认回退原值 */
function moduleLabel(module: string): string {
  return operationModuleLabel(module, facets.value ?? undefined)
}

function actionLabel(action: string): string {
  return operationActionLabel(action, facets.value ?? undefined)
}

/* ——— 筛选选项（平铺，模块与动作相互独立，不做目录分组） ——— */
const moduleOptions = computed(() => facets.value?.modules ?? [])
const actionOptions = computed(() =>
  (facets.value?.actions ?? []).map((a) => ({
    label: actionLabel(a.value),
    value: a.value,
  })),
)
const resultOptions = computed(() => facets.value?.results ?? [])
const actorTypeOptions = computed(() => facets.value?.actorTypes ?? [])

async function fetchFacets() {
  try {
    const res = await operationLogApi.facets()
    facets.value = res.data
  } catch {
    // facets 加载失败不阻塞列表，下拉仅回退显示原始值
  }
}

async function fetchList() {
  loading.value = true
  try {
    // 归一化筛选：空串 / null → undefined（axios 省略 undefined 参数）
    const params: OperationLogQuery = {
      page: query.page,
      pageSize: query.pageSize,
      keyword: query.keyword?.trim() || undefined,
      module: query.module || undefined,
      action: query.action || undefined,
      result: query.result || undefined,
      actorType: query.actorType || undefined,
      dateFrom: query.dateFrom || undefined,
      dateTo: query.dateTo || undefined,
    }
    const res = await operationLogApi.list(params)
    items.value = res.data.items
    total.value = res.data.total
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

/** 任一筛选变化：重置到第 1 页并重新加载 */
function onFilterChange() {
  query.page = 1
  fetchList()
}

function search() {
  query.page = 1
  fetchList()
}

function reset() {
  query.keyword = undefined
  query.module = undefined
  query.action = undefined
  query.result = undefined
  query.actorType = undefined
  query.dateFrom = undefined
  query.dateTo = undefined
  query.page = 1
  fetchList()
}

async function openDetail(item: OperationLogListItem) {
  detail.value = null
  detailVisible.value = true
  detailLoading.value = true
  try {
    const res = await operationLogApi.detail(item.id)
    detail.value = res.data
  } catch (e) {
    message.error((e as Error).message)
    detailVisible.value = false
  } finally {
    detailLoading.value = false
  }
}

onMounted(() => {
  fetchFacets()
  fetchList()
})
</script>

<template>
  <MainLayout>
    <div class="page-top">
      <ModuleHeader
        index="10"
        title="日志管理"
        description="细粒度记录系统操作行为，支持关键词 / 模块 / 动作 / 结果 / 操作者筛选与详情查看"
      />

      <div class="toolbar">
        <div class="toolbar-row">
          <n-input
            v-model:value="query.keyword"
            placeholder="搜索摘要 / 目标 / 错误信息"
            clearable
            style="width: 220px"
            @keydown.enter="search"
          />
          <n-select
            v-model:value="query.module"
            :options="moduleOptions"
            placeholder="模块"
            clearable
            style="width: 130px"
            @update:value="onFilterChange"
          />
          <n-select
            v-model:value="query.action"
            :options="actionOptions"
            placeholder="动作"
            clearable
            style="width: 150px"
            @update:value="onFilterChange"
          />
          <n-select
            v-model:value="query.result"
            :options="resultOptions"
            placeholder="结果"
            clearable
            style="width: 110px"
            @update:value="onFilterChange"
          />
          <n-select
            v-model:value="query.actorType"
            :options="actorTypeOptions"
            placeholder="操作者"
            clearable
            style="width: 110px"
            @update:value="onFilterChange"
          />
          <input
            v-model="query.dateFrom"
            type="date"
            class="date-input"
            title="开始日期"
            @change="onFilterChange"
          />
          <span class="date-sep">至</span>
          <input
            v-model="query.dateTo"
            type="date"
            class="date-input"
            title="结束日期"
            @change="onFilterChange"
          />
          <n-button class="btn-outline" size="small" @click="search">搜索</n-button>
          <n-button class="btn-outline" size="small" @click="reset">重置</n-button>
        </div>
      </div>
    </div>

    <div class="page-scroll">
      <n-spin :show="loading">
        <n-empty v-if="!items.length && !loading" description="暂无操作日志" />
        <div v-else class="table-wrap">
          <table class="log-table">
            <thead>
              <tr>
                <th class="cell-time">操作时间</th>
                <th class="cell-module">模块</th>
                <th class="cell-action">动作</th>
                <th class="cell-result">结果</th>
                <th class="cell-actor">操作者</th>
                <th class="cell-target">目标</th>
                <th class="cell-summary">摘要</th>
                <th class="cell-duration">耗时</th>
                <th class="cell-op">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in items" :key="item.id">
                <td class="cell-time">{{ formatDateTime(item.createdAt) }}</td>
                <td class="cell-module">{{ moduleLabel(item.module) }}</td>
                <td class="cell-action">{{ actionLabel(item.action) }}</td>
                <td class="cell-result">
                  <n-tag
                    :type="operationResultTagType(item.result)"
                    size="small"
                    round
                  >
                    {{ operationResultLabel(item.result) }}
                  </n-tag>
                </td>
                <td class="cell-actor">
                  <n-tag
                    :type="operationActorTagType(item.actorType)"
                    size="small"
                    round
                  >
                    {{ item.actorName ?? operationActorLabel(item.actorType) }}
                  </n-tag>
                </td>
                <td class="cell-target" :title="targetLabel(item)">
                  {{ targetLabel(item) }}
                </td>
                <td class="cell-summary" :title="item.summary">
                  {{ item.summary }}
                </td>
                <td class="cell-duration mono">{{ durationLabel(item.durationMs) }}</td>
                <td class="cell-op">
                  <n-button class="btn-outline" size="small" @click="openDetail(item)">
                    详情
                  </n-button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </n-spin>

      <pagination-bar
        :page="query.page ?? 1"
        :page-size="query.pageSize ?? 20"
        :total="total"
        @update:page="(p: number) => { query.page = p; fetchList() }"
        @update:page-size="(s: number) => { query.pageSize = s; query.page = 1; fetchList() }"
      />
    </div>

    <!-- 日志详情弹窗 -->
    <n-modal
      v-model:show="detailVisible"
      preset="card"
      title="日志详情"
      style="width: 640px; max-width: 90vw"
    >
      <n-spin :show="detailLoading">
        <template v-if="detail">
          <div class="detail-body">
            <section class="detail-section">
              <h3 class="detail-title">基本信息</h3>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">操作时间</span>
                  <span class="detail-value">{{ formatDateTime(detail.createdAt) }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">模块</span>
                  <span class="detail-value">{{ moduleLabel(detail.module) }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">动作</span>
                  <span class="detail-value">{{ actionLabel(detail.action) }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">结果</span>
                  <span class="detail-value">
                    <n-tag
                      :type="operationResultTagType(detail.result)"
                      size="small"
                      round
                    >
                      {{ operationResultLabel(detail.result) }}
                    </n-tag>
                  </span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">操作者</span>
                  <span class="detail-value">
                    <n-tag
                      :type="operationActorTagType(detail.actorType)"
                      size="small"
                      round
                    >
                      {{ detail.actorName ?? operationActorLabel(detail.actorType) }}
                    </n-tag>
                  </span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">耗时</span>
                  <span class="detail-value mono">{{ durationLabel(detail.durationMs) }}</span>
                </div>
                <div class="detail-item detail-item-wide">
                  <span class="detail-label">摘要</span>
                  <span class="detail-value">{{ detail.summary }}</span>
                </div>
              </div>
            </section>

            <section class="detail-section">
              <h3 class="detail-title">请求上下文</h3>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">Method</span>
                  <span class="detail-value mono">{{ requestContextValue(detail.actorType, detail.method) }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">Path</span>
                  <span class="detail-value mono">{{ requestContextValue(detail.actorType, detail.path) }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">IP</span>
                  <span class="detail-value mono">{{ requestContextValue(detail.actorType, detail.ip) }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">User-Agent</span>
                  <span class="detail-value">{{ requestContextValue(detail.actorType, detail.userAgent) }}</span>
                </div>
              </div>
            </section>

            <section class="detail-section">
              <h3 class="detail-title">目标对象</h3>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">类型</span>
                  <span class="detail-value">{{ detail.targetType ?? '—' }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">ID</span>
                  <span class="detail-value mono">{{ detail.targetId ?? '—' }}</span>
                </div>
                <div class="detail-item detail-item-wide">
                  <span class="detail-label">标题</span>
                  <span class="detail-value">{{ detail.targetTitle ?? '—' }}</span>
                </div>
              </div>
            </section>

            <section
              v-if="detail.diff !== undefined && detail.diff !== null"
              class="detail-section"
            >
              <h3 class="detail-title">变更（diff）</h3>
              <pre class="detail-pre">{{ safeStringify(detail.diff) }}</pre>
            </section>

            <section
              v-if="detail.detail !== undefined && detail.detail !== null"
              class="detail-section"
            >
              <h3 class="detail-title">详情（detail）</h3>
              <pre class="detail-pre">{{ safeStringify(detail.detail) }}</pre>
            </section>

            <section
              v-if="detail.metadata !== undefined && detail.metadata !== null"
              class="detail-section"
            >
              <h3 class="detail-title">元数据（metadata）</h3>
              <pre class="detail-pre">{{ safeStringify(detail.metadata) }}</pre>
            </section>

            <section
              v-if="detail.errorCode || detail.errorMessage"
              class="detail-section detail-error"
            >
              <h3 class="detail-title">错误信息</h3>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">错误码</span>
                  <span class="detail-value mono">{{ detail.errorCode ?? '—' }}</span>
                </div>
                <div class="detail-item detail-item-wide">
                  <span class="detail-label">错误信息</span>
                  <span class="detail-value">{{ detail.errorMessage ?? '—' }}</span>
                </div>
              </div>
            </section>

            <section class="detail-section">
              <h3 class="detail-title">关联 ID</h3>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">requestId</span>
                  <span class="detail-value mono">{{ detail.requestId ?? '—' }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">correlationId</span>
                  <span class="detail-value mono">{{ detail.correlationId ?? '—' }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">traceId</span>
                  <span class="detail-value mono">{{ detail.traceId ?? '—' }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">taskRunId</span>
                  <span class="detail-value mono">{{ detail.taskRunId ?? '—' }}</span>
                </div>
              </div>
            </section>
          </div>
        </template>
      </n-spin>
    </n-modal>
  </MainLayout>
</template>

<style scoped>
.toolbar {
  margin-bottom: 16px;
}

.toolbar-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.date-input {
  height: 32px;
  padding: 0 8px;
  background: #fff;
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius);
  color: var(--vs-text);
  font-size: 12px;
  outline: none;
  cursor: pointer;
}
.date-input:hover,
.date-input:focus {
  border-color: var(--vs-primary);
}

.date-sep {
  font-size: 12px;
  color: var(--vs-text-secondary);
}

/* — 日志表格 — */
.table-wrap {
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius);
  overflow-x: auto;
  overflow-y: hidden;
  margin-bottom: 16px;
  background: var(--vs-surface);
}

.log-table {
  width: 100%;
  min-width: 1080px;
  border-collapse: collapse;
  font-size: 12px;
  color: var(--vs-text);
}

.log-table th,
.log-table td {
  padding: 9px 12px;
  text-align: left;
  border-bottom: 1px solid var(--vs-border);
  vertical-align: middle;
}

.log-table thead th {
  background: var(--vs-bg);
  font-size: 12px;
  font-weight: 600;
  color: var(--vs-text-secondary);
  white-space: nowrap;
}

.log-table tbody tr:last-child td {
  border-bottom: none;
}

.log-table tbody tr:hover td {
  background: #faf9f4;
}

.cell-time {
  width: 152px;
  white-space: nowrap;
  color: var(--vs-text-secondary);
  font-family: ui-monospace, monospace;
  font-size: 11px;
}

.cell-module {
  width: 88px;
  white-space: nowrap;
}

.cell-action {
  width: 112px;
  white-space: nowrap;
}

.cell-result {
  width: 96px;
}

.cell-actor {
  width: 104px;
}

.cell-target {
  width: 148px;
  max-width: 148px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--vs-text-secondary);
}

.cell-summary {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--vs-text-secondary);
}

.cell-duration {
  width: 84px;
  white-space: nowrap;
  color: var(--vs-text-secondary);
}

.cell-op {
  width: 76px;
  white-space: nowrap;
}

.mono {
  font-family: ui-monospace, monospace;
  font-size: 11px;
}

/* — 详情弹窗 — */
.detail-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.detail-section {
  min-width: 0;
}

.detail-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--vs-text);
  margin-bottom: 10px;
}

.detail-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 20px;
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.detail-item-wide {
  grid-column: 1 / -1;
}

.detail-label {
  font-size: 11px;
  color: var(--vs-text-muted);
}

.detail-value {
  font-size: 13px;
  color: var(--vs-text);
  word-break: break-all;
}

.detail-error {
  border-left: 3px solid #c59860;
  padding-left: 12px;
  background: #fff4df;
  border-radius: var(--vs-radius);
  padding: 10px 12px;
}
.detail-error .detail-title {
  color: #815219;
}

.detail-pre {
  margin: 0;
  max-height: 260px;
  overflow: auto;
  padding: 10px 12px;
  background: var(--vs-bg);
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius);
  font-family: ui-monospace, monospace;
  font-size: 12px;
  line-height: 1.5;
  color: var(--vs-text);
  white-space: pre-wrap;
  word-break: break-all;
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
