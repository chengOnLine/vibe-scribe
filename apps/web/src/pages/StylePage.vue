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
  NTag,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import PaginationBar from '@/components/common/PaginationBar.vue'
import ViewToggle from '@/components/common/ViewToggle.vue'
import StatusBadge from '@/components/common/StatusBadge.vue'
import { styleApi } from '@/services/config.api'
import { useConfigModule } from '@/composables/useConfigModule'
import { PublishingPlatform, type StyleProfile } from '@vibe-scribe/shared'

const message = useMessage()
const mod = useConfigModule<StyleProfile, Partial<StyleProfile>>({
  list: styleApi.list as never,
  create: styleApi.create,
  update: styleApi.update,
  remove: styleApi.remove,
  enable: styleApi.enable,
  disable: styleApi.disable,
})

const platformOptions = [
  { label: '小红书', value: PublishingPlatform.Xiaohongshu },
  { label: '头条号', value: PublishingPlatform.Toutiao },
  { label: '百家号', value: PublishingPlatform.Baijiahao },
]

const platformLabels: Record<string, string> = Object.fromEntries(
  platformOptions.map((item) => [item.value, item.label]),
)

function stylePlatforms(item: StyleProfile) {
  return item.applicablePlatforms?.length ? item.applicablePlatforms : []
}

const form = reactive<Partial<StyleProfile>>({
  name: '',
  description: '',
  prompt: '',
  status: 'draft',
  applicablePlatforms: [],
})

function openCreate() {
  Object.assign(form, {
    name: '',
    description: '',
    prompt: '',
    status: 'draft',
    applicablePlatforms: [],
  })
  mod.openCreate()
}

function openEdit(item: StyleProfile) {
  Object.assign(form, {
    name: item.name,
    description: item.description ?? '',
    prompt: item.prompt,
    status: item.status,
    applicablePlatforms: [...stylePlatforms(item)],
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
    <div class="page-top">
      <ModuleHeader
        index="06"
        title="风格管理"
        description="管控 AI 生成文章的表达质量"
      >
        <template #actions>
          <n-button type="primary" @click="openCreate">新建风格</n-button>
        </template>
      </ModuleHeader>

      <div class="toolbar">
        <div class="toolbar-row">
          <n-input
            v-model:value="mod.query.keyword"
            placeholder="搜索名称 / 描述 / 提示词"
            clearable
            style="width: 240px"
            @keydown.enter="mod.search"
          />
          <view-toggle v-model:model-value="mod.viewMode" />
          <n-button class="btn-outline" size="small" @click="mod.search">搜索</n-button>
        </div>
        <div class="filter-tabs">
          <button :class="['filter-tab', { active: mod.query.status === undefined }]" @click="mod.query.status = undefined; mod.search()">全部状态</button>
          <button :class="['filter-tab', { active: mod.query.status === 'draft' }]" @click="mod.query.status = 'draft'; mod.search()">草稿</button>
          <button :class="['filter-tab', { active: mod.query.status === 'active' }]" @click="mod.query.status = 'active'; mod.search()">启用</button>
          <button :class="['filter-tab', { active: mod.query.status === 'disabled' }]" @click="mod.query.status = 'disabled'; mod.search()">停用</button>
          <button :class="['filter-tab', { active: mod.query.status === 'archived' }]" @click="mod.query.status = 'archived'; mod.search()">归档</button>
        </div>
      </div>
    </div>

    <div class="page-scroll">
    <n-spin :show="mod.loading">
      <n-empty v-if="!mod.items.length && !mod.loading" description="暂无风格" />
      <div v-else :class="['record-grid', mod.viewMode === 'list' ? 'is-list' : '']">
        <article v-for="item in mod.items" :key="item.id" class="record-card">
          <div class="card-title">
            <span class="card-name">{{ item.name }}</span>
            <status-badge :status="item.status" />
          </div>
          <p v-if="item.description" class="card-desc">{{ item.description }}</p>
          <p class="card-prompt">{{ item.prompt }}</p>
          <div class="platform-tags">
            <n-tag
              v-if="!stylePlatforms(item).length"
              size="small"
              round
            >
              全部平台
            </n-tag>
            <template v-else>
              <n-tag
                v-for="platform in stylePlatforms(item)"
                :key="platform"
                size="small"
                round
              >
                {{ platformLabels[platform] ?? platform }}
              </n-tag>
            </template>
          </div>
          <div class="card-actions">
            <n-button class="btn-outline" size="medium" @click="openEdit(item)">编辑</n-button>
            <n-button
              v-if="item.status !== 'archived'"
              class="btn-outline"
              size="medium"
              @click="mod.toggleStatus(item)"
            >
              {{ item.status === 'active' ? '停用' : '启用' }}
            </n-button>
            <n-button
              v-if="item.status === 'active' || item.status === 'disabled'"
              class="btn-outline"
              size="medium"
              @click="styleApi.archive(item.id).then(() => { message.success('已归档'); mod.fetchList() })"
            >
              归档
            </n-button>
            <n-popconfirm @positive-click="mod.removeItem(item.id)">
              <template #trigger>
                <n-button class="btn-danger" size="medium">删除</n-button>
              </template>
              删除后已引用文章保留内容，确认删除？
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
        <n-form-item label="适用平台">
          <n-select
            v-model:value="form.applicablePlatforms"
            multiple
            clearable
            :options="platformOptions"
            placeholder="留空表示全部平台"
          />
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
  height: 200px;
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
.card-desc {
  font-size: 12px;
  color: var(--vs-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.card-prompt {
  font-size: 12px;
  color: var(--vs-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.platform-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  min-height: 22px;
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
