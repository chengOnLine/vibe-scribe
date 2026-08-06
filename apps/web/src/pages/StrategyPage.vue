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
  NTag,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import ViewToggle from '@/components/common/ViewToggle.vue'
import StatusBadge from '@/components/common/StatusBadge.vue'
import PaginationBar from '@/components/common/PaginationBar.vue'
import { strategyApi } from '@/services/config.api'
import { useConfigModule } from '@/composables/useConfigModule'
import type { ContentStrategy } from '@vibe-scribe/shared'

const message = useMessage()
const mod = useConfigModule<ContentStrategy, Partial<ContentStrategy>>({
  list: strategyApi.list as never,
  create: strategyApi.create,
  update: strategyApi.update,
  remove: strategyApi.remove,
  enable: strategyApi.enable,
  disable: strategyApi.disable,
})

const form = reactive<Partial<ContentStrategy>>({
  name: '',
  industry: '通用',
  description: '',
  audience: '',
  businessGoal: '',
  painPoints: '',
  angles: '',
  tone: '',
  status: 'active',
})

function openCreate() {
  Object.assign(form, {
    name: '',
    industry: '通用',
    description: '',
    audience: '',
    businessGoal: '',
    painPoints: '',
    angles: '',
    tone: '',
    status: 'active',
  })
  mod.openCreate()
}

function openEdit(item: ContentStrategy) {
  Object.assign(form, {
    name: item.name,
    industry: item.industry,
    description: item.description ?? '',
    audience: item.audience,
    businessGoal: item.businessGoal ?? '',
    painPoints: item.painPoints ?? '',
    angles: item.angles ?? '',
    tone: item.tone ?? '',
    status: item.status,
  })
  mod.openEdit(item.id)
}

async function submit() {
  if (!form.name?.trim()) {
    message.error('请填写策略名称')
    return
  }
  if (!form.audience?.trim()) {
    message.error('请填写目标人群')
    return
  }
  try {
    await mod.submit({ ...form })
    message.success('已保存')
  } catch (e) {
    message.error((e as Error).message)
  }
}

async function setCurrent(item: ContentStrategy) {
  await strategyApi.setCurrent(item.id)
  message.success(`已将「${item.name}」设为当前策略`)
  mod.fetchList()
}

onMounted(() => mod.fetchList())
</script>

<template>
  <MainLayout>
    <ModuleHeader
      index="05"
      title="内容策略"
      description="管理账号定位、目标受众、内容方向与选题规则"
    >
      <template #actions>
        <n-button type="primary" @click="openCreate">新建策略</n-button>
      </template>
    </ModuleHeader>

    <n-space class="toolbar" align="center" :wrap="true">
      <n-input
        v-model:value="mod.query.keyword"
        placeholder="搜索策略名称 / 说明 / 行业"
        clearable
        style="width: 240px"
        @keydown.enter="mod.search"
      />
      <n-select
        v-model:value="mod.query.status"
        :options="[
          { label: '全部状态', value: undefined },
          { label: '启用', value: 'active' },
          { label: '停用', value: 'disabled' },
        ]"
        style="width: 120px"
        @update:value="mod.search"
      />
      <view-toggle v-model:model-value="mod.viewMode" />
      <n-button size="small" @click="mod.search">搜索</n-button>
    </n-space>

    <n-spin :show="mod.loading">
      <n-empty v-if="!mod.items.length && !mod.loading" description="暂无策略" />
      <div v-else :class="['record-grid', mod.viewMode === 'list' ? 'is-list' : '']">
        <n-card v-for="item in mod.items" :key="item.id" size="small" class="record-card">
          <div class="card-head">
            <div class="card-title">
              <span>{{ item.name }}</span>
              <status-badge :status="item.status" />
              <n-tag v-if="item.isCurrent" type="success" size="small" round>当前</n-tag>
            </div>
          </div>
          <div class="card-meta">
            <span>行业：{{ item.industry }}</span>
            <span>目标人群：{{ item.audience }}</span>
            <span v-if="item.businessGoal">商业目标：{{ item.businessGoal }}</span>
            <span v-if="item.tone">语气：{{ item.tone }}</span>
          </div>
          <div class="card-actions">
            <n-button size="tiny" quaternary @click="setCurrent(item)">设为当前</n-button>
            <n-button size="tiny" quaternary @click="openEdit(item)">编辑</n-button>
            <n-button size="tiny" quaternary @click="mod.toggleStatus(item)">
              {{ item.status === 'active' ? '停用' : '启用' }}
            </n-button>
            <n-popconfirm @positive-click="mod.removeItem(item.id)">
              <template #trigger>
                <n-button size="tiny" quaternary type="error">删除</n-button>
              </template>
              删除后不影响历史文章，确认删除？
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
      :title="mod.editingId ? '编辑策略' : '新建策略'"
      style="width: 560px"
    >
      <n-form label-placement="top">
        <n-form-item label="策略名称（必填）" required>
          <n-input v-model:value="form.name" placeholder="例如：AI 办公实测博主" />
        </n-form-item>
        <n-form-item label="所属行业（必填）" required>
          <n-input v-model:value="form.industry" placeholder="例如：AI 工具、教育培训" />
        </n-form-item>
        <n-form-item label="策略说明">
          <n-input v-model:value="form.description" type="textarea" :rows="2" />
        </n-form-item>
        <n-form-item label="目标人群（必填）" required>
          <n-input v-model:value="form.audience" type="textarea" :rows="2" />
        </n-form-item>
        <n-form-item label="商业目标">
          <n-input v-model:value="form.businessGoal" />
        </n-form-item>
        <n-form-item label="核心痛点">
          <n-input v-model:value="form.painPoints" type="textarea" :rows="2" />
        </n-form-item>
        <n-form-item label="建议切入角度">
          <n-input v-model:value="form.angles" placeholder="例如：趋势解读 / 痛点拆解 / 实操方法" />
        </n-form-item>
        <n-form-item label="语气与风格">
          <n-input v-model:value="form.tone" placeholder="例如：务实、带结论" />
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
  margin-bottom: 8px;
}
.card-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--vs-text-secondary);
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
