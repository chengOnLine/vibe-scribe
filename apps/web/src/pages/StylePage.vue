<script setup lang="ts">
import { onMounted, reactive } from 'vue'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NCard,
  NEmpty,
  NForm,
  NFormItem,
  NInput,
  NModal,
  NPopconfirm,
  NSelect,
  NSpace,
  NSpin,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import ViewToggle from '@/components/common/ViewToggle.vue'
import StatusBadge from '@/components/common/StatusBadge.vue'
import PaginationBar from '@/components/common/PaginationBar.vue'
import { styleApi } from '@/services/config.api'
import { useConfigModule } from '@/composables/useConfigModule'
import type { StyleProfile } from '@vibe-scribe/shared'

const message = useMessage()
const mod = useConfigModule<StyleProfile, Partial<StyleProfile>>({
  list: styleApi.list as never,
  create: styleApi.create,
  update: styleApi.update,
  remove: styleApi.remove,
  enable: styleApi.enable,
  disable: styleApi.disable,
})

const form = reactive<Partial<StyleProfile>>({
  name: '',
  description: '',
  prompt: '',
  status: 'draft',
})

function openCreate() {
  Object.assign(form, { name: '', description: '', prompt: '', status: 'draft' })
  mod.openCreate()
}

function openEdit(item: StyleProfile) {
  Object.assign(form, {
    name: item.name,
    description: item.description ?? '',
    prompt: item.prompt,
    status: item.status,
  })
  mod.openEdit(item.id)
}

async function submit() {
  if (!form.name?.trim()) return message.error('请填写风格名称')
  if (!form.prompt?.trim()) return message.error('请填写提示词')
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
    <ModuleHeader
      index="06"
      title="风格管理"
      description="管控 AI 生成文章的表达质量"
    >
      <template #actions>
        <n-button type="primary" @click="openCreate">新建风格</n-button>
      </template>
    </ModuleHeader>

    <n-space class="toolbar" align="center" :wrap="true">
      <n-input
        v-model:value="mod.query.keyword"
        placeholder="搜索名称 / 描述 / 提示词"
        clearable
        style="width: 240px"
        @keydown.enter="mod.search"
      />
      <n-select
        v-model:value="mod.query.status"
        :options="[
          { label: '全部状态', value: undefined },
          { label: '草稿', value: 'draft' },
          { label: '启用', value: 'active' },
          { label: '停用', value: 'disabled' },
          { label: '归档', value: 'archived' },
        ]"
        style="width: 120px"
        @update:value="mod.search"
      />
      <view-toggle v-model:model-value="mod.viewMode" />
      <n-button size="small" @click="mod.search">搜索</n-button>
    </n-space>

    <n-spin :show="mod.loading">
      <n-empty v-if="!mod.items.length && !mod.loading" description="暂无风格" />
      <div v-else :class="['record-grid', mod.viewMode === 'list' ? 'is-list' : '']">
        <n-card v-for="item in mod.items" :key="item.id" size="small" class="record-card">
          <div class="card-head">
            <div class="card-title">
              <span>{{ item.name }}</span>
              <status-badge :status="item.status" />
            </div>
          </div>
          <p v-if="item.description" class="card-desc">{{ item.description }}</p>
          <p class="card-prompt">{{ item.prompt }}</p>
          <div class="card-actions">
            <n-button size="tiny" quaternary @click="openEdit(item)">编辑</n-button>
            <n-button
              v-if="item.status !== 'archived'"
              size="tiny"
              quaternary
              @click="mod.toggleStatus(item)"
            >
              {{ item.status === 'active' ? '停用' : '启用' }}
            </n-button>
            <n-button
              v-if="item.status === 'active' || item.status === 'disabled'"
              size="tiny"
              quaternary
              @click="styleApi.archive(item.id).then(() => { message.success('已归档'); mod.fetchList() })"
            >
              归档
            </n-button>
            <n-popconfirm @positive-click="mod.removeItem(item.id)">
              <template #trigger>
                <n-button size="tiny" quaternary type="error">删除</n-button>
              </template>
              删除后已引用文章保留内容，确认删除？
            </n-popconfirm>
          </div>
        </n-card>
      </div>
    </n-spin>

    <pagination-bar
      :page="mod.query.page"
      :page-size="mod.query.pageSize"
      :total="mod.total"
      @update:page="(p: number) => { mod.query.page = p; mod.fetchList() }"
    />

    <n-modal
      v-model:show="mod.modalVisible"
      preset="card"
      :title="mod.editingId ? '编辑风格' : '新建风格'"
      style="width: 560px"
    >
      <n-form label-placement="top">
        <n-form-item label="风格名称（必填）" required>
          <n-input v-model:value="form.name" placeholder="例如：清晰方法论" />
        </n-form-item>
        <n-form-item label="描述">
          <n-input v-model:value="form.description" type="textarea" :rows="2" />
        </n-form-item>
        <n-form-item label="提示词（必填）" required>
          <n-input v-model:value="form.prompt" type="textarea" :rows="4" />
        </n-form-item>
        <n-form-item label="状态">
          <n-select
            v-model:value="form.status"
            :options="[
              { label: '草稿', value: 'draft' },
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
.toolbar {
  margin-bottom: 16px;
}
.record-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 12px;
}
.record-grid.is-list {
  grid-template-columns: 1fr;
}
.card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  margin-bottom: 6px;
}
.card-desc {
  font-size: 12px;
  color: var(--vs-text-secondary);
  margin-bottom: 6px;
}
.card-prompt {
  font-size: 12px;
  color: var(--vs-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.card-actions {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
  margin-top: 12px;
}
.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
