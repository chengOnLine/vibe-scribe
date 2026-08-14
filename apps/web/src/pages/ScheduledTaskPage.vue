<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NEmpty,
  NInput,
  NInputNumber,
  NModal,
  NSelect,
  NSpin,
  NSwitch,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import StatusBadge from '@/components/common/StatusBadge.vue'
import {
  scheduledTaskApi,
  type ScheduledTaskView,
  type TaskRunView,
} from '@/services/scheduled-task.api'
import { sourceApi } from '@/services/config.api'
import type { SourceConfig } from '@vibe-scribe/shared'
import { formatTaskDateTime } from '@/utils/scheduledTask'

const message = useMessage()

const tasks = ref<ScheduledTaskView[]>([])
const runs = ref<TaskRunView[]>([])
const loading = ref(false)
const runsLoading = ref(false)
/** 正在执行的任务 key（对应按钮转 loading） */
const runningKey = ref<string | null>(null)
/** 运行历史按任务过滤（undefined = 全部） */
const filterKey = ref<string | undefined>(undefined)

async function fetchTasks() {
  loading.value = true
  try {
    const res = await scheduledTaskApi.list()
    tasks.value = res.data
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

async function fetchRuns() {
  runsLoading.value = true
  try {
    const params = filterKey.value
      ? { taskKey: filterKey.value, limit: 20 }
      : { limit: 20 }
    const res = await scheduledTaskApi.runs(params)
    runs.value = res.data
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    runsLoading.value = false
  }
}

function refresh() {
  return Promise.all([fetchTasks(), fetchRuns()])
}

async function runNow(task: ScheduledTaskView) {
  runningKey.value = task.key
  try {
    const res = await scheduledTaskApi.runNow(task.key)
    const view = res.data
    if (view.status === 'success') {
      message.success(view.detail ?? '执行成功')
    } else if (view.status === 'failed') {
      message.error(view.errorMessage ?? '执行失败')
    } else {
      message.warning(view.detail ?? '任务正在执行中，已跳过本次')
    }
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    runningKey.value = null
    await refresh()
  }
}

function filterBy(key: string | undefined) {
  filterKey.value = key
  fetchRuns()
}

/* ——— 配置弹窗 ——— */
/** 正在配置的任务（null = 弹窗关闭） */
const configTask = ref<ScheduledTaskView | null>(null)
const configLoading = ref(false)
const configSaving = ref(false)
/** 配置表单：cron / 开关 / 参数（按 paramsMeta 渲染控件） */
const configForm = ref<{ cron: string; enabled: boolean; params: Record<string, any> }>(
  { cron: '', enabled: true, params: {} },
)
/** 启用信源下拉选项（multiSource 参数用），打开弹窗时懒加载并缓存 */
const sourceOptions = ref<Array<{ label: string; value: string }>>([])

/** 打开配置弹窗：读取生效配置 + 加载启用信源选项 */
async function openConfig(task: ScheduledTaskView) {
  configTask.value = task
  configLoading.value = true
  configForm.value = { cron: '', enabled: true, params: {} }
  try {
    const cfgRes = await scheduledTaskApi.getConfig(task.key)
    const cfg = cfgRes.data
    configForm.value = {
      cron: cfg.schedule,
      enabled: cfg.enabled,
      params: { ...(cfg.params ?? {}) },
    }
    if (task.paramsMeta.some((meta) => meta.type === 'multiSource')) {
      const srcRes = await sourceApi.list({ page: 1, pageSize: 100, status: 'active' })
      sourceOptions.value = (
        (srcRes.data as { items: SourceConfig[] }).items ?? []
      ).map((s) => ({ label: s.name, value: s.id }))
    } else {
      sourceOptions.value = []
    }
  } catch (e) {
    message.error((e as Error).message)
    configTask.value = null
  } finally {
    configLoading.value = false
  }
}

/** 保存配置：cron/开关/参数一并提交，改动即时生效 */
async function saveConfig() {
  const task = configTask.value
  if (!task) return
  // 归一化参数，保证类型符合后端 DTO（清空的多选 → []，清空的文本 → ''）
  const params: Record<string, unknown> = {}
  for (const m of task.paramsMeta) {
    const v = configForm.value.params[m.key]
    if (m.type === 'multiSource') params[m.key] = Array.isArray(v) ? v : []
    else if (m.type === 'boolean') params[m.key] = Boolean(v)
    else if (m.type === 'number') params[m.key] = Number(v)
    else params[m.key] = typeof v === 'string' ? v : ''
  }
  configSaving.value = true
  try {
    await scheduledTaskApi.updateConfig(task.key, {
      cron: configForm.value.cron,
      enabled: configForm.value.enabled,
      params,
    })
    message.success('配置已保存')
    configTask.value = null
    await refresh()
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    configSaving.value = false
  }
}

/** 运行历史参数行：按任务 paramsMeta 的标签展示本次实际参数 */
function formatRunParams(run: TaskRunView): string | null {
  if (!run.params) return null
  const meta = tasks.value.find((t) => t.key === run.taskKey)?.paramsMeta ?? []
  const raw = run.params as Record<string, unknown>
  if (!meta.length) {
    const entries = Object.entries(raw).filter(([, v]) => v !== undefined && v !== null && v !== '')
    return entries.length ? `参数：${entries.map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(' · ')}` : null
  }
  const parts: string[] = []
  for (const m of meta) {
    const v = raw[m.key]
    if (v === undefined || v === null || v === '') continue
    let val: string
    if (m.type === 'boolean') val = v ? '是' : '否'
    else if (m.type === 'multiSource') {
      const ids = Array.isArray(v) ? (v as string[]) : []
      const nameOf = (id: string) =>
        sourceOptions.value.find((o) => o.value === id)?.label ?? id
      val = ids.length ? ids.map(nameOf).join('、') : '全部'
    } else val = String(v)
    parts.push(`${m.label}=${val}`)
  }
  return parts.length ? `参数：${parts.join(' · ')}` : null
}

/** 运行历史视图（预计算参数展示行，避免模板里重复调用） */
const runsWithParams = computed(() =>
  runs.value.map((run) => ({ ...run, paramsLine: formatRunParams(run) })),
)

onMounted(refresh)
</script>

<template>
  <MainLayout>
    <div class="page-top">
      <ModuleHeader
        index="09"
        title="定时任务"
        description="热点库自动维护：过期清理与热度刷新；运行历史可审计，未来任务（定期生成/发布文章）沿用同一注册表扩展"
      >
        <template #actions>
          <n-button class="btn-outline" size="medium" @click="refresh">刷新</n-button>
        </template>
      </ModuleHeader>
    </div>

    <div class="page-scroll">
      <!-- 任务卡片 -->
      <n-spin :show="loading">
        <n-empty v-if="!tasks.length && !loading" description="暂无定时任务" />
        <div v-else class="task-grid">
          <article v-for="task in tasks" :key="task.key" class="task-card">
            <div class="card-head">
              <div class="card-title">
                <span class="card-name">{{ task.name }}</span>
                <span class="card-key">{{ task.key }}</span>
              </div>
              <n-tag
                :type="task.enabled ? 'success' : 'default'"
                size="small"
                round
              >
                {{ task.enabled ? '启用' : '停用' }}
              </n-tag>
            </div>
            <p class="card-desc">{{ task.description }}</p>
            <div class="card-row">
              <span class="row-label">Cron 表达式</span>
              <code class="cron">{{ task.schedule }}</code>
            </div>
            <div class="card-row">
              <span class="row-label">上次运行</span>
              <template v-if="task.lastRun">
                <status-badge :status="task.lastRun.status" />
                <span class="row-value last-detail">
                  {{ task.lastRun.detail ?? task.lastRun.errorMessage ?? '—' }}
                </span>
                <span class="row-time">{{ formatTaskDateTime(task.lastRun.startedAt) }}</span>
              </template>
              <span v-else class="row-value">暂无记录</span>
            </div>
            <div class="card-actions">
              <n-button
                v-if="task.configurable"
                size="medium"
                class="btn-outline"
                @click="openConfig(task)"
              >
                配置
              </n-button>
              <n-button
                type="primary"
                size="medium"
                :loading="runningKey === task.key"
                @click="runNow(task)"
              >
                立即执行
              </n-button>
            </div>
          </article>
        </div>
      </n-spin>

      <!-- 运行历史 -->
      <section class="runs-section">
        <div class="runs-head">
          <h2 class="runs-title">运行历史</h2>
          <div class="filter-tabs">
            <button
              :class="['filter-tab', { active: filterKey === undefined }]"
              @click="filterBy(undefined)"
            >
              全部
            </button>
            <button
              v-for="t in tasks"
              :key="t.key"
              :class="['filter-tab', { active: filterKey === t.key }]"
              @click="filterBy(t.key)"
            >
              {{ t.name }}
            </button>
          </div>
        </div>
        <n-spin :show="runsLoading">
          <n-empty
            v-if="!runs.length && !runsLoading"
            description="暂无运行记录，可点击卡片上的「立即执行」触发一次"
          />
          <div v-else class="run-list">
            <div
              v-for="run in runsWithParams"
              :key="run.id ?? `${run.taskKey}-${run.startedAt}`"
              class="run-row"
            >
              <div class="run-main">
                <span class="run-task">{{ run.taskName }}</span>
                <status-badge :status="run.status" />
                <span class="run-detail">{{ run.detail ?? run.errorMessage ?? '—' }}</span>
                <span class="run-time">
                  {{ formatTaskDateTime(run.startedAt) }} ~
                  {{ formatTaskDateTime(run.finishedAt) }}
                </span>
              </div>
              <p v-if="run.paramsLine" class="run-params">{{ run.paramsLine }}</p>
            </div>
          </div>
        </n-spin>
      </section>
    </div>

    <!-- 任务配置弹窗 -->
    <n-modal
      :show="configTask !== null"
      preset="card"
      title="任务配置"
      style="max-width: 500px"
      :mask-closable="false"
      @update:show="(v) => { if (!v) configTask = null }"
    >
      <n-spin :show="configLoading">
        <div v-if="configTask" class="config-form">
          <div class="config-row">
            <span class="config-label">任务</span>
            <span class="config-value">
              <span class="config-name">{{ configTask.name }}</span>
              <code class="card-key">{{ configTask.key }}</code>
            </span>
          </div>
          <div class="config-row">
            <span class="config-label">定时调度</span>
            <n-input
              v-model:value="configForm.cron"
              placeholder="cron 表达式，如 0 2 * * *"
            />
          </div>
          <div class="config-row">
            <span class="config-label">启用</span>
            <n-switch v-model:value="configForm.enabled" />
          </div>
          <template v-for="m in configTask.paramsMeta" :key="m.key">
            <div class="config-row">
              <span class="config-label">{{ m.label }}</span>
              <n-select
                v-if="m.type === 'multiSource'"
                v-model:value="configForm.params[m.key]"
                multiple
                clearable
                :options="sourceOptions"
                placeholder="不选 = 采集全部启用信源"
              />
              <n-input
                v-else-if="m.type === 'text'"
                v-model:value="configForm.params[m.key]"
                placeholder="留空 = 不过滤"
              />
              <n-input-number
                v-else-if="m.type === 'number'"
                v-model:value="configForm.params[m.key]"
                :min="m.min"
                :max="m.max"
                style="flex: 1"
              />
              <n-switch v-else v-model:value="configForm.params[m.key]" />
            </div>
          </template>
        </div>
      </n-spin>
      <template #footer>
        <div class="modal-footer">
          <n-button
            size="medium"
            class="btn-outline"
            :disabled="configSaving"
            @click="configTask = null"
          >
            取消
          </n-button>
          <n-button
            type="primary"
            size="medium"
            :loading="configSaving"
            :disabled="configLoading"
            @click="saveConfig"
          >
            保存
          </n-button>
        </div>
      </template>
    </n-modal>
  </MainLayout>
</template>

<style scoped>
/* — 任务卡片 — */
.task-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}

.task-card {
  background: var(--vs-surface);
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.card-name {
  font-size: 16px;
  font-weight: 700;
  color: var(--vs-text);
  white-space: nowrap;
}

.card-key {
  font-family: ui-monospace, monospace;
  font-size: 11px;
  color: var(--vs-text-secondary);
  background: var(--vs-chip-bg);
  border: 1px solid var(--vs-border-light);
  border-radius: 999px;
  padding: 1px 8px;
  white-space: nowrap;
}

.card-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--vs-text-secondary);
}

.card-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.row-label {
  font-size: 12px;
  color: var(--vs-text-secondary);
  flex-shrink: 0;
}

.cron {
  font-family: ui-monospace, monospace;
  font-size: 12px;
  color: var(--vs-primary);
  background: var(--vs-primary-soft);
  border: 1px solid var(--vs-primary-soft-border);
  border-radius: var(--vs-radius);
  padding: 2px 8px;
}

.row-value {
  font-size: 12px;
  color: var(--vs-text);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.last-detail {
  color: var(--vs-text-secondary);
  flex: 1;
}

.row-time {
  font-size: 12px;
  color: var(--vs-text-muted);
  flex-shrink: 0;
}

.card-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: auto;
  padding-top: 4px;
}

/* — 运行历史 — */
.runs-section {
  background: var(--vs-surface);
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius);
  padding: 16px;
}

.runs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.runs-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--vs-text);
}

.filter-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.run-list {
  display: flex;
  flex-direction: column;
}

.run-row {
  padding: 10px 2px;
  border-bottom: 1px solid var(--vs-border);
  min-width: 0;
}

.run-row:last-child {
  border-bottom: none;
}

.run-main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.run-params {
  margin: 6px 0 0;
  padding-left: 12px;
  font-size: 12px;
  color: var(--vs-text-muted);
  line-height: 1.5;
  word-break: break-all;
}

.run-task {
  font-size: 13px;
  font-weight: 600;
  color: var(--vs-text);
  flex-shrink: 0;
}

.run-detail {
  font-size: 12px;
  color: var(--vs-text-secondary);
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.run-time {
  font-size: 12px;
  color: var(--vs-text-muted);
  flex-shrink: 0;
}

/* — 配置弹窗 — */
.config-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.config-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.config-label {
  font-size: 13px;
  color: var(--vs-text-secondary);
  width: 72px;
  flex-shrink: 0;
}

.config-row > .n-input,
.config-row > .n-select {
  flex: 1;
}

.config-value {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.config-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--vs-text);
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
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
