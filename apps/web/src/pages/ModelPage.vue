<script setup lang="ts">
import { onMounted, reactive } from 'vue'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NEmpty,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NPopconfirm,
  NSelect,
  NSpin,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import PaginationBar from '@/components/common/PaginationBar.vue'
import ViewToggle from '@/components/common/ViewToggle.vue'
import StatusBadge from '@/components/common/StatusBadge.vue'
import { modelApi } from '@/services/config.api'
import { useConfigModule } from '@/composables/useConfigModule'
import type { ModelConfig } from '@vibe-scribe/shared'
import { MODEL_PURPOSE_LABELS } from '@vibe-scribe/shared'

const purposeOptions = Object.entries(MODEL_PURPOSE_LABELS).map(([value, label]) => ({
  label,
  value,
}))

function purposesLabel(purposes?: string[]): string {
  if (!purposes?.length) return '通用（全部任务）'
  const labels = (MODEL_PURPOSE_LABELS as Record<string, string>)
  return purposes.map((p) => labels[p] ?? p).join(' / ')
}

const message = useMessage()
const mod = useConfigModule<ModelConfig, ModelForm>({
  list: modelApi.list as never,
  create: modelApi.create as never,
  update: modelApi.update as never,
  remove: modelApi.remove,
  enable: modelApi.enable,
  disable: modelApi.disable,
})

interface ModelForm {
  protocol: string
  name: string
  modelId: string
  baseUrl: string
  apiKey: string
  purposes: string[]
  status: string
  description: string
  maxTokens: number | null
}

const form = reactive<ModelForm>({
  protocol: 'openai_compatible',
  name: '',
  modelId: '',
  baseUrl: '',
  apiKey: '',
  purposes: ['general'],
  status: 'active',
  description: '',
  maxTokens: null,
})

function openCreate() {
  Object.assign(form, {
    protocol: 'openai_compatible',
    name: '',
    modelId: '',
    baseUrl: '',
    apiKey: '',
    purposes: ['general'],
    status: 'active',
    description: '',
    maxTokens: null,
  })
  mod.openCreate()
}

function openEdit(item: ModelConfig) {
  Object.assign(form, {
    protocol: item.protocol,
    name: item.name,
    modelId: item.modelId,
    baseUrl: item.baseUrl,
    apiKey: '',
    purposes: item.purposes?.length ? item.purposes : ['general'],
    status: item.status,
    description: item.description ?? '',
    maxTokens: item.maxTokens ?? null,
  })
  mod.openEdit(item.id)
}

async function submit() {
  if (!form.name) return message.error('请填写模型名称')
  if (!form.modelId) return message.error('请填写模型 ID')
  if (!form.baseUrl) return message.error('请填写 Base URL')
  if (!mod.editingId && !form.apiKey) return message.error('请填写 API Key')
  try {
    // apiKey 为空时置为 undefined（axios 会省略该字段，后端保留原密文）
    await mod.submit({
      ...form,
      apiKey: form.apiKey || undefined,
    } as ModelForm)
    message.success('已保存')
  } catch (e) {
    message.error((e as Error).message)
  }
}

async function testConnection(item: ModelConfig) {
  try {
    const res = await modelApi.test(item.id)
    const data = res.data as { success: boolean; latencyMs: number; message?: string }
    if (data.success) {
      message.success(`连接成功，延迟 ${data.latencyMs}ms`)
    } else {
      message.error(data.message ?? '连接失败')
    }
  } catch (e) {
    message.error((e as Error).message)
  }
}

onMounted(() => mod.fetchList())
</script>

<template>
  <MainLayout>
    <div class="page-top">
      <ModuleHeader
        index="08"
        title="模型管理"
        description="管理协议、模型名称、Base URL 与 API Key（脱敏展示）"
      >
        <template #actions>
          <n-button type="primary" @click="openCreate">新建模型</n-button>
        </template>
      </ModuleHeader>

      <div class="toolbar">
        <div class="toolbar-row">
          <n-input
            v-model:value="mod.query.keyword"
            placeholder="搜索名称 / 模型 ID / 用途"
            clearable
            style="width: 240px"
            @keydown.enter="mod.search"
          />
          <view-toggle v-model:model-value="mod.viewMode" />
          <n-button class="btn-outline" size="small" @click="mod.search">搜索</n-button>
        </div>
        <div class="filter-tabs">
          <button :class="['filter-tab', { active: mod.query.status === undefined }]" @click="mod.query.status = undefined; mod.search()">全部状态</button>
          <button :class="['filter-tab', { active: mod.query.status === 'active' }]" @click="mod.query.status = 'active'; mod.search()">启用</button>
          <button :class="['filter-tab', { active: mod.query.status === 'disabled' }]" @click="mod.query.status = 'disabled'; mod.search()">停用</button>
        </div>
      </div>
    </div>

    <div class="page-scroll">
    <n-spin :show="mod.loading">
      <n-empty v-if="!mod.items.length && !mod.loading" description="暂无模型配置" />
      <div v-else :class="['record-grid', mod.viewMode === 'list' ? 'is-list' : '']">
        <article v-for="item in mod.items" :key="item.id" class="record-card">
          <div class="card-title">
            <span class="card-name">{{ item.name }}</span>
            <status-badge :status="item.status" />
          </div>
          <div class="card-meta">
            <span>协议：{{ item.protocol }}</span>
            <span>模型 ID：{{ item.modelId }}</span>
            <span class="mono">Base URL：{{ item.baseUrl }}</span>
            <span>API Key：{{ item.apiKeyMasked }}</span>
            <span>用途：{{ purposesLabel(item.purposes) }}</span>
            <span>Max Tokens：{{ item.maxTokens ?? '默认 4000' }}</span>
          </div>
          <div class="card-actions">
            <n-button class="btn-outline" size="medium" @click="testConnection(item)">测试</n-button>
            <n-button class="btn-outline" size="medium" @click="openEdit(item)">编辑</n-button>
            <n-button class="btn-outline" size="medium" @click="mod.toggleStatus(item)">
              {{ item.status === 'active' ? '停用' : '启用' }}
            </n-button>
            <n-popconfirm @positive-click="mod.removeItem(item.id)">
              <template #trigger>
                <n-button class="btn-danger" size="medium">删除</n-button>
              </template>
              历史生成记录保留模型快照，确认删除？
            </n-popconfirm>
          </div>
        </article>
      </div>
    </n-spin>

    <pagination-bar
      :page="mod.query.page"
      :page-size="mod.query.pageSize"
      :total="mod.total"
      @update:page="(p: number) => { mod.query.page = p; mod.fetchList() }"
      @update:page-size="(s: number) => { mod.query.pageSize = s; mod.query.page = 1; mod.fetchList() }"
    />
    </div>

    <n-modal
      v-model:show="mod.modalVisible"
      preset="card"
      :title="mod.editingId ? '编辑模型' : '新建模型'"
      style="width: 560px"
    >
      <n-form label-placement="top">
        <n-form-item label="协议（必填）" required>
          <n-select
            v-model:value="form.protocol"
            :options="[
              { label: 'OpenAI 兼容', value: 'openai_compatible' },
              { label: 'Anthropic', value: 'anthropic' },
              { label: '自定义 HTTP', value: 'custom_http' },
            ]"
          />
        </n-form-item>
        <n-form-item label="模型名称（必填）" required>
          <n-input v-model:value="form.name" placeholder="例如：GPT 写作主模型" />
        </n-form-item>
        <n-form-item label="模型 ID（必填）" required>
          <n-input v-model:value="form.modelId" placeholder="例如：gpt-4o-mini" />
        </n-form-item>
        <n-form-item label="Base URL（必填）" required>
          <n-input v-model:value="form.baseUrl" placeholder="https://api.openai.com/v1" />
        </n-form-item>
        <n-form-item label="API Key" required>
          <n-input
            v-model:value="form.apiKey"
            type="password"
            show-password-on="click"
            :placeholder="mod.editingId ? '留空则不修改' : '必填'"
          />
        </n-form-item>
        <n-form-item label="用途（可多选）">
          <n-select
            v-model:value="form.purposes"
            multiple
            :options="purposeOptions"
            placeholder="选择模型可承担的任务（可多选）"
          />
        </n-form-item>
        <n-form-item label="Max Tokens（可选）">
          <n-input-number
            v-model:value="form.maxTokens"
            :min="1"
            :max="384000"
            placeholder="留空使用默认 4000"
            style="width: 100%"
          />
        </n-form-item>
        <n-form-item label="描述">
          <n-input v-model:value="form.description" type="textarea" :rows="2" />
        </n-form-item>
        <n-form-item label="状态">
          <n-select
            v-model:value="form.status"
            :options="[
              { label: '启用', value: 'active' },
              { label: '停用', value: 'disabled' },
            ]"
          />
        </n-form-item>
      </n-form>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="mod.modalVisible = false">取消</n-button>
          <n-button type="primary" @click="submit">保存</n-button>
        </div>
      </template>
    </n-modal>
  </MainLayout>
</template>

<style scoped>
.toolbar { margin-bottom: 16px; }
.toolbar-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.filter-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
.record-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}
.record-grid.is-list {
  grid-template-columns: 1fr;
}

.record-card {
  background: var(--vs-surface);
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 250px;
  overflow: hidden;
}
.card-title {
  display: flex;
  align-items: center;
  gap: 8px;
}
.card-name {
  font-size: 16px;
  font-weight: 700;
  color: var(--vs-text);
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.card-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--vs-text-secondary);
  overflow: hidden;
}
.card-meta span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mono {
  font-family: ui-monospace, monospace;
  font-size: 11px;
}
.card-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  margin-top: auto;
  padding-top: 4px;
}

:deep(.btn-outline.n-button) { background: #fff; border: 1px solid var(--vs-border); color: var(--vs-text); border-radius: var(--vs-radius); }
:deep(.btn-outline.n-button:hover) { border-color: var(--vs-primary); color: var(--vs-primary); }
:deep(.btn-danger.n-button) { background: #FFF4DF; border: 1px solid #C59860; color: #815219; border-radius: var(--vs-radius); }
:deep(.btn-danger.n-button:hover) { background: #FFE8C0; }

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
