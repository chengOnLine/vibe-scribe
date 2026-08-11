<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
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
import { strategyApi, styleApi } from '@/services/config.api'
import { useConfigModule } from '@/composables/useConfigModule'
import { formatKeywordText, parseKeywordText } from '@/utils/keyword'
import {
  PublishingPlatform,
  type ContentStrategy,
  type PlatformStyleBinding,
  type StrategyRelevanceMode,
  type StyleProfile,
} from '@vibe-scribe/shared'

const message = useMessage()
const mod = useConfigModule<ContentStrategy, Partial<ContentStrategy>>({
  list: strategyApi.list as never,
  create: strategyApi.create,
  update: strategyApi.update,
  remove: strategyApi.remove,
  enable: strategyApi.enable,
  disable: strategyApi.disable,
})

const platformOptions = [
  { label: '小红书', value: PublishingPlatform.Xiaohongshu },
  { label: '头条号', value: PublishingPlatform.Toutiao },
  { label: '百家号', value: PublishingPlatform.Baijiahao },
]
const platformLabels: Record<string, string> = Object.fromEntries(
  platformOptions.map((item) => [item.value, item.label]),
)
const styleProfiles = ref<StyleProfile[]>([])
const includeKeywordText = ref('')
const excludeKeywordText = ref('')
const platformStyleIds = reactive<Record<PublishingPlatform, string | null>>({
  [PublishingPlatform.Xiaohongshu]: null,
  [PublishingPlatform.Toutiao]: null,
  [PublishingPlatform.Baijiahao]: null,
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
  includeKeywords: [],
  excludeKeywords: [],
  relevanceMode: 'standard',
  status: 'active',
  platformStyles: [],
})

const relevanceModeOptions: Array<{ label: string; value: StrategyRelevanceMode }> = [
  { label: '宽松：尽量多给灵感', value: 'loose' },
  { label: '标准：兼顾数量和相关性', value: 'standard' },
  { label: '严格：宁可少也别跑偏', value: 'strict' },
]

function resetPlatformStyleIds(bindings: PlatformStyleBinding[] = []) {
  for (const option of platformOptions) {
    platformStyleIds[option.value] =
      bindings.find((item) => item.platform === option.value)?.styleId ?? null
  }
}

function selectedPlatformStyles() {
  return platformOptions
    .map((option) => ({
      platform: option.value,
      styleId: platformStyleIds[option.value],
    }))
    .filter((item): item is PlatformStyleBinding => Boolean(item.styleId))
}

function styleOptions(platform: PublishingPlatform) {
  return styleProfiles.value
    .filter((style) => {
      const platforms = style.applicablePlatforms ?? []
      return !platforms.length || platforms.includes(platform)
    })
    .map((style) => ({ label: style.name, value: style.id }))
}

function platformStyleSummary(item: ContentStrategy) {
  const bindings = item.platformStyles ?? []
  if (!bindings.length) return '未设置平台默认风格'
  return bindings
    .map(
      (binding) =>
        `${platformLabels[binding.platform] ?? binding.platform}: ${
          binding.styleName ?? binding.styleId
        }`,
    )
    .join(' / ')
}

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
    includeKeywords: [],
    excludeKeywords: [],
    relevanceMode: 'standard',
    status: 'active',
    platformStyles: [],
  })
  includeKeywordText.value = ''
  excludeKeywordText.value = ''
  resetPlatformStyleIds()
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
    includeKeywords: item.includeKeywords ?? [],
    excludeKeywords: item.excludeKeywords ?? [],
    relevanceMode: item.relevanceMode ?? 'standard',
    status: item.status,
    platformStyles: item.platformStyles ?? [],
  })
  includeKeywordText.value = formatKeywordText(item.includeKeywords)
  excludeKeywordText.value = formatKeywordText(item.excludeKeywords)
  resetPlatformStyleIds(item.platformStyles ?? [])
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
    await mod.submit({
      ...form,
      includeKeywords: parseKeywordText(includeKeywordText.value),
      excludeKeywords: parseKeywordText(excludeKeywordText.value),
      relevanceMode: (form.relevanceMode ?? 'standard') as StrategyRelevanceMode,
      platformStyles: selectedPlatformStyles(),
    })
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

async function loadStyles() {
  try {
    const result = await styleApi.list({
      page: 1,
      pageSize: 100,
      status: 'active',
    })
    styleProfiles.value = result.data.items
  } catch (e) {
    message.error((e as Error).message)
  }
}

onMounted(() => {
  mod.fetchList()
  loadStyles()
})
</script>

<template>
  <MainLayout>
    <div class="page-top">
      <ModuleHeader
        index="05"
        title="内容策略"
        description="管理账号定位、目标受众、内容方向与选题规则"
      >
        <template #actions>
          <n-button type="primary" @click="openCreate">新建策略</n-button>
        </template>
      </ModuleHeader>

      <div class="toolbar">
        <div class="toolbar-row">
          <n-input
            v-model:value="mod.query.keyword"
            placeholder="搜索策略名称 / 说明 / 行业"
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
        <n-empty v-if="!mod.items.length && !mod.loading" description="暂无策略" />
        <div v-else :class="['record-grid', mod.viewMode === 'list' ? 'is-list' : '']">
          <article v-for="item in mod.items" :key="item.id" class="record-card">
            <div class="card-title">
              <span class="card-name">{{ item.name }}</span>
              <status-badge :status="item.status" />
              <n-tag v-if="item.isCurrent" type="success" size="small" round>当前</n-tag>
            </div>
            <div class="card-meta">
              <span>行业：{{ item.industry }}</span>
              <span>目标人群：{{ item.audience }}</span>
              <span v-if="item.businessGoal">商业目标：{{ item.businessGoal }}</span>
              <span v-if="item.tone">语气：{{ item.tone }}</span>
              <span>平台风格：{{ platformStyleSummary(item) }}</span>
            </div>
            <div class="card-actions">
              <n-button class="btn-outline" size="medium" @click="setCurrent(item)">设为当前</n-button>
              <n-button class="btn-outline" size="medium" @click="openEdit(item)">编辑</n-button>
              <n-button class="btn-outline" size="medium" @click="mod.toggleStatus(item)">
                {{ item.status === 'active' ? '停用' : '启用' }}
              </n-button>
              <n-popconfirm @positive-click="mod.removeItem(item.id)">
                <template #trigger>
                  <n-button class="btn-danger" size="medium">删除</n-button>
                </template>
                删除后不影响历史文章，确认删除？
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
      :title="mod.editingId ? '编辑策略' : '新建策略'"
      style="width: 560px"
    >
      <n-form label-placement="top">
        <n-form-item label="策略名称（必填）" required>
          <n-input v-model:value="form.name" placeholder="例如：AI 开发者热点行动指南" />
        </n-form-item>
        <n-form-item label="所属行业（必填）" required>
          <n-input v-model:value="form.industry" placeholder="例如：AI 编程、前端开发、Vibe Coding" />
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
          <n-input v-model:value="form.angles" placeholder="例如：开发者影响 / 可执行实验 / 前端工作流" />
        </n-form-item>
        <n-form-item label="语气与风格">
          <n-input v-model:value="form.tone" placeholder="例如：事实优先、像同事交流、结论明确" />
        </n-form-item>
        <n-form-item label="推荐关键词">
          <n-input
            v-model:value="includeKeywordText"
            type="textarea"
            :rows="3"
            placeholder="每行一个，或用逗号分隔；例如：AI、Cursor、Codex、前端"
          />
        </n-form-item>
        <n-form-item label="排除关键词">
          <n-input
            v-model:value="excludeKeywordText"
            type="textarea"
            :rows="2"
            placeholder="例如：国际政治、娱乐八卦、体育赛事"
          />
        </n-form-item>
        <n-form-item label="推荐严格度">
          <n-select
            v-model:value="form.relevanceMode"
            :options="relevanceModeOptions"
          />
        </n-form-item>
        <n-form-item label="小红书默认风格">
          <n-select
            v-model:value="platformStyleIds.xiaohongshu"
            clearable
            :options="styleOptions(PublishingPlatform.Xiaohongshu)"
          />
        </n-form-item>
        <n-form-item label="头条号默认风格">
          <n-select
            v-model:value="platformStyleIds.toutiao"
            clearable
            :options="styleOptions(PublishingPlatform.Toutiao)"
          />
        </n-form-item>
        <n-form-item label="百家号默认风格">
          <n-select
            v-model:value="platformStyleIds.baijiahao"
            clearable
            :options="styleOptions(PublishingPlatform.Baijiahao)"
          />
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
.record-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 10px; margin-bottom: 16px; }
.record-grid.is-list { grid-template-columns: 1fr; }

.record-card { background: var(--vs-surface); border: 1px solid var(--vs-border-card); border-radius: var(--vs-radius); padding: 14px; display: flex; flex-direction: column; gap: 8px; height: 250px; overflow: hidden; }
.card-title { display: flex; align-items: center; gap: 8px; }
.card-name { font-size: 16px; font-weight: 700; color: var(--vs-text); display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
.card-meta { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--vs-text-secondary); overflow: hidden; }
.card-meta span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card-actions { display: flex; justify-content: flex-end; gap: 6px; margin-top: auto; padding-top: 4px; }

:deep(.btn-outline.n-button) { background: #fff; border: 1px solid var(--vs-border); color: var(--vs-text); border-radius: var(--vs-radius); }
:deep(.btn-outline.n-button:hover) { border-color: var(--vs-primary); color: var(--vs-primary); }
:deep(.btn-danger.n-button) { background: #FFF4DF; border: 1px solid #C59860; color: #815219; border-radius: var(--vs-radius); }
:deep(.btn-danger.n-button:hover) { background: #FFE8C0; }

.modal-footer { display: flex; justify-content: flex-end; gap: 8px; }
</style>
