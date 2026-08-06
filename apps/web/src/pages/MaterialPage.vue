<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NCard,
  NDropdown,
  NEmpty,
  NForm,
  NFormItem,
  NImage,
  NInput,
  NModal,
  NPopconfirm,
  NSelect,
  NSpace,
  NSpin,
  NTag,
  NUpload,
  type UploadFileInfo,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import ViewToggle from '@/components/common/ViewToggle.vue'
import TagInput from '@/components/common/TagInput.vue'
import PaginationBar from '@/components/common/PaginationBar.vue'
import { materialApi, uploadApi } from '@/services/material.api'
import { aiApi } from '@/services/ai.api'
import type { Material } from '@vibe-scribe/shared'

const message = useMessage()
const items = ref<Material[]>([])
const loading = ref(false)
const total = ref(0)
const viewMode = ref<'grid' | 'list'>('grid')
const query = reactive({ page: 1, pageSize: 12, keyword: '', type: undefined as string | undefined, source: undefined as string | undefined })
const modalType = ref<'article' | 'media_pack' | null>(null)
const editingId = ref<string | null>(null)

const articleForm = reactive({
  title: '',
  description: '',
  aiSummary: '',
  body: '',
  myThought: '',
  keywords: [] as string[],
})
const packForm = reactive({
  title: '',
  description: '',
  keywords: [] as string[],
  files: [] as string[],
})

async function fetchList() {
  loading.value = true
  try {
    const params: Record<string, unknown> = { page: query.page, pageSize: query.pageSize }
    if (query.keyword) params.keyword = query.keyword
    if (query.type) params.type = query.type
    if (query.source) params.source = query.source
    const res = await materialApi.list(params)
    items.value = (res.data as { items: Material[]; total: number }).items
    total.value = (res.data as { items: Material[]; total: number }).total
  } finally {
    loading.value = false
  }
}

function search() {
  query.page = 1
  fetchList()
}

function openCreate(type: 'article' | 'media_pack') {
  modalType.value = type
  editingId.value = null
  if (type === 'article') {
    Object.assign(articleForm, { title: '', description: '', aiSummary: '', body: '', myThought: '', keywords: [] })
  } else {
    Object.assign(packForm, { title: '', description: '', keywords: [], files: [] })
  }
}

function openEdit(item: Material) {
  modalType.value = item.type
  editingId.value = item.id
  if (item.type === 'article') {
    Object.assign(articleForm, {
      title: item.title,
      description: item.description ?? '',
      aiSummary: item.aiSummary ?? '',
      body: item.body ?? '',
      myThought: item.myThought ?? '',
      keywords: item.keywords ?? [],
    })
  } else {
    Object.assign(packForm, {
      title: item.title,
      description: item.description ?? '',
      keywords: item.keywords ?? [],
      files: item.mediaFiles?.map((f) => f.id) ?? [],
    })
  }
}

async function submit() {
  try {
    if (modalType.value === 'article') {
      if (!articleForm.title.trim()) return message.error('请填写素材标题')
      if (!articleForm.body.trim()) return message.error('请填写正文')
      if (editingId.value) {
        await materialApi.update(editingId.value, { ...articleForm })
      } else {
        await materialApi.createArticle({ ...articleForm })
      }
    } else {
      if (!packForm.title.trim()) return message.error('请填写媒体包标题')
      if (!packForm.files.length) return message.error('请至少上传 1 个文件')
      if (editingId.value) {
        await materialApi.update(editingId.value, {
          title: packForm.title,
          description: packForm.description,
          keywords: packForm.keywords,
          mediaFileIds: packForm.files,
        })
      } else {
        await materialApi.createMediaPack({ ...packForm, mediaFileIds: packForm.files })
      }
    }
    message.success('已保存')
    modalType.value = null
    fetchList()
  } catch (e) {
    message.error((e as Error).message)
  }
}

async function removeItem(item: Material) {
  try {
    await materialApi.remove(item.id)
    if (items.value.length === 1 && query.page > 1) query.page -= 1
    message.success('已删除')
    fetchList()
  } catch (e) {
    message.error((e as Error).message)
  }
}

async function citeToWorkbench(item: Material) {
  try {
    const res = await materialApi.citeToWorkbench(item.id)
    const { articleId } = res.data as { articleId: string }
    message.success('已引用到工作台')
    window.location.href = `/workbench/${articleId}`
  } catch (e) {
    message.error((e as Error).message)
  }
}

async function handleUpload(files: UploadFileInfo[]) {
  const file = files[files.length - 1]?.file
  if (!file) return
  try {
    const res = await uploadApi.upload(file)
    const data = res.data as { id: string; url: string; kind: string }
    packForm.files = [...packForm.files, data.id]
    message.success('上传成功')
  } catch (e) {
    message.error((e as Error).message)
  }
}

const summarizing = ref(false)

async function generateSummary() {
  if (!editingId.value) {
    message.warning('请先保存素材，再进行 AI 摘要')
    return
  }
  summarizing.value = true
  try {
    const res = await aiApi.summarizeMaterial(editingId.value)
    const data = res.data as { summary: string }
    articleForm.aiSummary = data.summary
    message.success('AI 摘要已生成，保存后生效')
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    summarizing.value = false
  }
}

onMounted(fetchList)
</script>

<template>
  <MainLayout>
    <ModuleHeader
      index="03"
      title="素材管理"
      description="管理媒体包与文章素材，维护关键词、来源与引用关系"
    >
      <template #actions>
        <n-dropdown
          trigger="click"
          :options="[
            { label: '新建文章素材', key: 'article' },
            { label: '新建媒体包', key: 'media_pack' },
          ]"
          @select="(key: string) => openCreate(key as 'article' | 'media_pack')"
        >
          <n-button type="primary">新建素材</n-button>
        </n-dropdown>
      </template>
    </ModuleHeader>

    <n-space class="toolbar" align="center" :wrap="true">
      <n-input v-model:value="query.keyword" placeholder="搜索标题 / 关键词 / 正文" clearable style="width: 240px" @keydown.enter="search" />
      <n-select
        v-model:value="query.type"
        :options="[
          { label: '全部类型', value: undefined },
          { label: '文章素材', value: 'article' },
          { label: '媒体包', value: 'media_pack' },
        ]"
        style="width: 130px"
        @update:value="search"
      />
      <n-select
        v-model:value="query.source"
        :options="[
          { label: '全部来源', value: undefined },
          { label: '人工上传', value: 'manual_upload' },
          { label: '热点雷达', value: 'hotspot_radar' },
        ]"
        style="width: 130px"
        @update:value="search"
      />
      <view-toggle v-model:model-value="viewMode" />
      <n-button size="small" @click="search">搜索</n-button>
    </n-space>

    <n-spin :show="loading">
      <n-empty v-if="!items.length && !loading" description="暂无素材" />
      <div v-else :class="['material-grid', viewMode === 'list' ? 'is-list' : '']">
        <n-card v-for="item in items" :key="item.id" size="small" class="material-card">
          <div v-if="item.type === 'media_pack'" class="thumb-row">
            <n-image
              v-for="f in (item.mediaFiles ?? []).slice(0, 4)"
              :key="f.id"
              :src="f.url"
              width="72"
              height="72"
              object-fit="cover"
              class="thumb"
            />
            <div v-if="(item.mediaFiles?.length ?? 0) > 4" class="more-thumbs">
              +{{ (item.mediaFiles?.length ?? 0) - 4 }}
            </div>
          </div>
          <div class="card-title">
            <n-tag size="small" round>{{ item.type === 'article' ? '文章素材' : '媒体包' }}</n-tag>
            <span>{{ item.title }}</span>
          </div>
          <p v-if="item.aiSummary" class="card-desc">{{ item.aiSummary }}</p>
          <p v-else-if="item.description" class="card-desc">{{ item.description }}</p>
          <div class="card-meta">
            <span>来源：{{ item.sourceType === 'manual_upload' ? '人工上传' : '热点雷达' }}</span>
            <span>{{ item.createdAt.slice(0, 10) }} 创建</span>
            <span v-if="item.referencedCount">被引用 {{ item.referencedCount }} 次</span>
          </div>
          <div v-if="item.keywords?.length" class="keyword-row">
            <n-tag v-for="k in item.keywords.slice(0, 4)" :key="k" size="tiny" bordered>{{ k }}</n-tag>
          </div>
          <div class="card-actions">
            <n-button size="tiny" quaternary type="primary" @click="citeToWorkbench(item)">引用</n-button>
            <n-button size="tiny" quaternary @click="openEdit(item)">编辑</n-button>
            <n-popconfirm @positive-click="removeItem(item)">
              <template #trigger>
                <n-button size="tiny" quaternary type="error">删除</n-button>
              </template>
              若素材已被引用将无法删除，确认删除？
            </n-popconfirm>
          </div>
        </n-card>
      </div>
    </n-spin>

    <pagination-bar :page="query.page" :page-size="query.pageSize" :total="total" @update:page="(p: number) => { query.page = p; fetchList() }" />

    <!-- 文章素材弹窗 -->
    <n-modal
      :show="modalType === 'article'"
      @update:show="(v: boolean) => { if (!v) modalType = null }"
      preset="card"
      :title="editingId ? '编辑文章素材' : '新建文章素材'"
      style="width: 600px"
    >
      <n-form label-placement="top">
        <n-form-item label="标题（必填）" required><n-input v-model:value="articleForm.title" /></n-form-item>
        <n-form-item label="描述"><n-input v-model:value="articleForm.description" type="textarea" :rows="2" /></n-form-item>
        <n-form-item label="AI 摘要">
          <div class="ai-summary-row">
            <n-input v-model:value="articleForm.aiSummary" type="textarea" :rows="2" />
            <n-button size="tiny" :loading="summarizing" @click="generateSummary">
              AI 生成摘要
            </n-button>
          </div>
        </n-form-item>
        <n-form-item label="正文（必填）" required><n-input v-model:value="articleForm.body" type="textarea" :rows="5" /></n-form-item>
        <n-form-item label="我的思考"><n-input v-model:value="articleForm.myThought" type="textarea" :rows="2" /></n-form-item>
        <n-form-item label="关键词（必填）" required>
          <tag-input v-model:model-value="articleForm.keywords" />
        </n-form-item>
      </n-form>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="modalType = null">取消</n-button>
          <n-button type="primary" @click="submit">保存</n-button>
        </div>
      </template>
    </n-modal>

    <!-- 媒体包弹窗 -->
    <n-modal
      :show="modalType === 'media_pack'"
      @update:show="(v: boolean) => { if (!v) modalType = null }"
      preset="card"
      :title="editingId ? '编辑媒体包' : '新建媒体包'"
      style="width: 600px"
    >
      <n-form label-placement="top">
        <n-form-item label="标题（必填）" required><n-input v-model:value="packForm.title" /></n-form-item>
        <n-form-item label="描述"><n-input v-model:value="packForm.description" type="textarea" :rows="2" /></n-form-item>
        <n-form-item label="媒体文件（至少 1 个）" required>
          <n-upload multiple :show-file-list="false" @update:file-list="handleUpload">
            <n-button size="small">上传文件</n-button>
          </n-upload>
          <div v-if="packForm.files.length" class="uploaded-files">
            <n-tag v-for="f in packForm.files" :key="f" closable @close="packForm.files = packForm.files.filter((x) => x !== f)">
              {{ f.slice(0, 8) }}
            </n-tag>
          </div>
        </n-form-item>
        <n-form-item label="关键词（必填）" required>
          <tag-input v-model:model-value="packForm.keywords" />
        </n-form-item>
      </n-form>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="modalType = null">取消</n-button>
          <n-button type="primary" @click="submit">保存</n-button>
        </div>
      </template>
    </n-modal>
  </MainLayout>
</template>

<style scoped>
.toolbar { margin-bottom: 16px; }
.material-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
.material-grid.is-list { grid-template-columns: 1fr; }
.thumb-row { display: flex; gap: 6px; margin-bottom: 10px; }
.thumb { border-radius: 4px; }
.more-thumbs { display: flex; align-items: center; justify-content: center; width: 72px; height: 72px; background: var(--vs-bg); border-radius: 4px; color: var(--vs-text-secondary); font-size: 12px; }
.card-title { display: flex; align-items: center; gap: 8px; font-weight: 600; margin-bottom: 6px; }
.card-desc { font-size: 12px; color: var(--vs-text-secondary); margin-bottom: 6px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.card-meta { display: flex; gap: 10px; font-size: 12px; color: var(--vs-text-secondary); flex-wrap: wrap; }
.keyword-row { display: flex; gap: 4px; margin-top: 8px; flex-wrap: wrap; }
.card-actions { display: flex; justify-content: flex-end; gap: 4px; margin-top: 12px; }
.modal-footer { display: flex; justify-content: flex-end; gap: 8px; }
.uploaded-files { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.ai-summary-row { display: flex; align-items: flex-start; gap: 8px; width: 100%; }
.ai-summary-row .n-input { flex: 1; }
</style>
