<script setup lang="ts">
import { onMounted, reactive } from 'vue'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NEmpty,
  NForm,
  NFormItem,
  NInput,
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
import { sourceApi } from '@/services/config.api'
import { useConfigModule } from '@/composables/useConfigModule'
import type { SourceConfig } from '@vibe-scribe/shared'

const message = useMessage()
const mod = useConfigModule<SourceConfig, Partial<SourceConfig>>(
  {
    list: sourceApi.list as never,
    create: sourceApi.create,
    update: sourceApi.update,
    remove: sourceApi.remove,
    enable: sourceApi.enable,
    disable: sourceApi.disable,
  },
  undefined,
  { type: undefined },
)

const typeOptions = [
  { label: '媒体网站', value: 'media_site' },
  { label: '博客/专栏', value: 'blog' },
  { label: '社交平台', value: 'social' },
  { label: 'RSS', value: 'rss' },
  { label: '手动录入', value: 'manual' },
]

const form = reactive<Partial<SourceConfig>>({
  name: '',
  status: 'active',
  type: 'blog',
  url: '',
  reliability: 'medium',
  description: '',
})

function openCreate() {
  Object.assign(form, {
    name: '',
    status: 'active',
    type: 'blog',
    url: '',
    reliability: 'medium',
    description: '',
  })
  mod.openCreate()
}

function openEdit(item: SourceConfig) {
  Object.assign(form, {
    name: item.name,
    status: item.status,
    type: item.type,
    url: item.url ?? '',
    reliability: item.reliability ?? 'medium',
    description: item.description ?? '',
  })
  mod.openEdit(item.id)
}

async function submit() {
  if (!form.name?.trim()) return message.error('请填写信源名称')
  if (!form.type) return message.error('请选择信源类型')
  try {
    await mod.submit({ ...form })
    message.success('已保存')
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
        index="07"
        title="信源管理"
        description="管理信源名称、状态、类型、地址与可信度"
      >
        <template #actions>
          <n-button type="primary" @click="openCreate">新建信源</n-button>
        </template>
      </ModuleHeader>

      <div class="toolbar">
        <div class="toolbar-row">
          <n-input
            v-model:value="mod.query.keyword"
            placeholder="搜索名称 / 描述 / 地址"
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
        <div class="filter-tabs" style="margin-top: 8px">
          <button :class="['filter-tab', { active: mod.query.type === undefined }]" @click="mod.query.type = undefined; mod.search()">全部类型</button>
          <button v-for="opt in typeOptions" :key="opt.value" :class="['filter-tab', { active: mod.query.type === opt.value }]" @click="mod.query.type = opt.value; mod.search()">{{ opt.label }}</button>
        </div>
      </div>
    </div>

    <div class="page-scroll">
    <n-spin :show="mod.loading">
      <n-empty v-if="!mod.items.length && !mod.loading" description="暂无信源" />
      <div v-else :class="['record-grid', mod.viewMode === 'list' ? 'is-list' : '']">
        <article v-for="item in mod.items" :key="item.id" class="record-card">
          <div class="card-title">
            <span class="card-name">{{ item.name }}</span>
            <status-badge :status="item.status" />
          </div>
          <div class="card-meta">
            <span>类型：{{ typeOptions.find((t) => t.value === item.type)?.label ?? item.type }}</span>
            <span v-if="item.url">地址：{{ item.url }}</span>
            <span v-if="item.reliability">可信度：{{ item.reliability }}</span>
            <span v-if="item.description">{{ item.description }}</span>
          </div>
          <div class="card-actions">
            <n-button class="btn-outline" size="medium" @click="openEdit(item)">编辑</n-button>
            <n-button class="btn-outline" size="medium" @click="mod.toggleStatus(item)">
              {{ item.status === 'active' ? '停用' : '启用' }}
            </n-button>
            <n-popconfirm @positive-click="mod.removeItem(item.id)">
              <template #trigger>
                <n-button class="btn-danger" size="medium">删除</n-button>
              </template>
              已入库素材保留来源文本，确认删除该信源？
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
      :title="mod.editingId ? '编辑信源' : '新建信源'"
      style="width: 520px"
    >
      <n-form label-placement="top">
        <n-form-item label="信源名称（必填）" required>
          <n-input v-model:value="form.name" placeholder="例如：少数派" />
        </n-form-item>
        <n-form-item label="信源类型（必填）" required>
          <n-select v-model:value="form.type" :options="typeOptions" />
        </n-form-item>
        <n-form-item label="地址">
          <n-input v-model:value="form.url" placeholder="https://" />
        </n-form-item>
        <n-form-item label="可信度">
          <n-select
            v-model:value="form.reliability"
            :options="[
              { label: '高', value: 'high' },
              { label: '中', value: 'medium' },
              { label: '低', value: 'low' },
            ]"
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
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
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
  height: 220px;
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
