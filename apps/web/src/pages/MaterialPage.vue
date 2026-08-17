<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NDropdown,
  NEmpty,
  NForm,
  NFormItem,
  NImage,
  NInput,
  NModal,
  NPopconfirm,
  NSpin,
  NUpload,
  type UploadFileInfo,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import PaginationBar from '@/components/common/PaginationBar.vue'
import ViewToggle from '@/components/common/ViewToggle.vue'
import TagInput from '@/components/common/TagInput.vue'
import RichTextEditor from '@/components/common/RichTextEditor.vue'
import { materialApi, uploadApi } from '@/services/material.api'
import { aiApi } from '@/services/ai.api'
import { extractFirstImageUrl, htmlToText } from '@/utils/richText'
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
  files: [] as { id: string; url: string; kind: string }[],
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
      files: item.mediaFiles?.map((f) => ({ id: f.id, url: f.url, kind: f.kind })) ?? [],
    })
  }
}

async function submit() {
  try {
    if (modalType.value === 'article') {
      if (!articleForm.title.trim()) return message.error('请填写素材标题')
      if (!htmlToText(articleForm.body)) return message.error('请填写正文')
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
          mediaFileIds: packForm.files.map((f) => f.id),
        })
      } else {
        await materialApi.createMediaPack({ ...packForm, mediaFileIds: packForm.files.map((f) => f.id) })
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

async function handleUpload(files: UploadFileInfo[]) {
  const file = files[files.length - 1]?.file
  if (!file) return
  try {
    const res = await uploadApi.upload(file)
    const data = res.data as { id: string; url: string; kind: string }
    packForm.files = [...packForm.files, data]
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

/** 文章素材封面：取正文首图，无图返回 undefined（卡片用品牌渐变占位） */
function coverFor(item: Material): string | undefined {
  if (item.type !== 'article') return undefined
  return extractFirstImageUrl(item.body)
}

/** 文章素材卡片预览：HTML 正文剥标签后截断成 2 行短摘要 */
function previewText(body: string): string {
  const t = htmlToText(body)
  return t.length > 120 ? `${t.slice(0, 120)}…` : t
}

function materialPreview(item: Material): string {
  if (item.aiSummary) return item.aiSummary
  if (item.description) return item.description
  if (item.type === 'article' && item.body) return previewText(item.body)
  return ''
}

function visibleMediaFiles(item: Material) {
  const files = item.mediaFiles ?? []
  return files.length > 6 ? files.slice(0, 5) : files.slice(0, 6)
}

function hiddenMediaCount(item: Material) {
  return Math.max((item.mediaFiles?.length ?? 0) - 5, 0)
}

function mediaPlaceholderCount(item: Material) {
  const count = item.mediaFiles?.length ?? 0
  return Math.max(6 - count, 0)
}

onMounted(fetchList)
</script>

<template>
  <MainLayout>
    <div class="page-top">
    <!-- Figma 模块栏：78% 毛玻璃 + 集成搜索栏 -->
    <div class="module-bar">
      <div class="module-bar-row">
        <div class="module-bar-title">
          <span class="module-index">02</span>
          <div class="module-bar-text">
            <h1>素材管理</h1>
            <p class="module-bar-desc">媒体包、文章两类素材；列表只展示，编辑进弹窗。</p>
          </div>
        </div>
        <div class="module-bar-actions">
          <n-dropdown
            trigger="click"
            :options="[
              { label: '新建文章素材', key: 'article' },
              { label: '新建媒体包', key: 'media_pack' },
            ]"
            @select="(key: string) => openCreate(key as 'article' | 'media_pack')"
          >
            <n-button type="primary">＋ 新增</n-button>
          </n-dropdown>
        </div>
      </div>
      <div class="searchbar">
        <n-input v-model:value="query.keyword" placeholder="搜索素材关键词、标题或正文摘要" clearable class="search-input" @keydown.enter="search" />
        <view-toggle v-model:model-value="viewMode" />
        <n-button class="btn-outline" size="small" @click="search">搜索</n-button>
      </div>
      <div class="filter-tabs" style="margin-top: 10px">
        <button :class="['filter-tab', { active: query.type === undefined }]" @click="query.type = undefined; search()">全部类型</button>
        <button :class="['filter-tab', { active: query.type === 'article' }]" @click="query.type = 'article'; search()">文章素材</button>
        <button :class="['filter-tab', { active: query.type === 'media_pack' }]" @click="query.type = 'media_pack'; search()">媒体包</button>
      </div>
      <div class="filter-tabs" style="margin-top: 10px">
        <button :class="['filter-tab', { active: query.source === undefined }]" @click="query.source = undefined; search()">全部来源</button>
        <button :class="['filter-tab', { active: query.source === 'manual_upload' }]" @click="query.source = 'manual_upload'; search()">人工上传</button>
        <button :class="['filter-tab', { active: query.source === 'hotspot_radar' }]" @click="query.source = 'hotspot_radar'; search()">热点雷达</button>
      </div>
    </div>
    </div>

    <div class="page-scroll">
    <n-spin :show="loading">
      <n-empty v-if="!items.length && !loading" description="暂无素材" />
      <div v-else :class="['material-grid', viewMode === 'list' ? 'is-list' : '']">
        <!-- 素材卡片 -->
        <article v-for="item in items" :key="item.id" class="record-card">
          <!-- 文章素材：封面块（正文首图 / 品牌渐变占位），标题叠封面上 -->
          <template v-if="item.type === 'article'">
            <div class="cover-block">
              <img
                v-if="coverFor(item)"
                :src="coverFor(item)"
                :alt="item.title"
                loading="lazy"
                class="cover-img"
              >
              <div v-else class="cover-placeholder">
                <span class="placeholder-badge">文章</span>
              </div>
              <div class="cover-overlay">
                <span class="cover-type-tag">文章素材</span>
                <strong class="cover-title" :title="item.title">{{ item.title }}</strong>
              </div>
              <div v-if="materialPreview(item)" class="cover-summary">
                <span class="summary-label">预览</span>
                <p>{{ materialPreview(item) }}</p>
              </div>
            </div>
            <div v-if="viewMode === 'list'" class="record-title">
              <strong>{{ item.title }}</strong>
            </div>
            <p v-if="viewMode === 'list' && materialPreview(item)" class="list-summary">{{ materialPreview(item) }}</p>
          </template>

          <!-- 媒体包：标题 + 缩略图区 -->
          <template v-else>
            <div class="record-title">
              <strong>{{ item.title }}</strong>
            </div>
            <p v-if="viewMode === 'list' && materialPreview(item)" class="list-summary">{{ materialPreview(item) }}</p>
            <div class="preview-block preview-media">
              <div class="media-thumbs">
                <div v-for="f in visibleMediaFiles(item)" :key="f.id" class="media-thumb">
                  <n-image :src="f.url" width="100%" height="100%" object-fit="cover" preview-disabled />
                </div>
                <div v-if="(item.mediaFiles?.length ?? 0) > 6" class="media-thumb more">
                  +{{ hiddenMediaCount(item) }}
                </div>
                <div
                  v-for="idx in mediaPlaceholderCount(item)"
                  :key="`placeholder-${item.id}-${idx}`"
                  class="media-thumb placeholder"
                />
              </div>
              <div v-if="materialPreview(item)" class="cover-summary">
                <span class="summary-label">预览</span>
                <p>{{ materialPreview(item) }}</p>
              </div>
            </div>
          </template>

          <!-- 元信息 -->
          <div class="record-meta">
            <span v-if="item.keywords?.length">关键字：{{ item.keywords.slice(0, 3).join('、') }}</span>
            <span>来源：{{ item.sourceType === 'manual_upload' ? 'manual_upload' : 'hotspot_radar' }}</span>
            <span>创建时间：{{ item.createdAt.slice(0, 10) }}</span>
            <span>引用：{{ item.referencedCount ?? 0 }} 篇文章</span>
          </div>

          <!-- 底部工具栏 -->
          <div class="record-toolbar">
            <n-button class="btn-outline" size="medium" @click="openEdit(item)">编辑</n-button>
            <n-popconfirm @positive-click="removeItem(item)">
              <template #trigger>
                <n-button class="btn-danger" size="medium">删除</n-button>
              </template>
              若素材已被引用将无法删除，确认删除？
            </n-popconfirm>
          </div>
        </article>
      </div>
    </n-spin>

    <pagination-bar
      :page="query.page"
      :page-size="query.pageSize"
      :total="total"
      @update:page="(p: number) => { query.page = p; fetchList() }"
      @update:page-size="(s: number) => { query.pageSize = s; query.page = 1; fetchList() }"
    />
    </div>

    <!-- 文章素材弹窗 -->
    <n-modal
      :show="modalType === 'article'"
      @update:show="(v: boolean) => { if (!v) modalType = null }"
      preset="card"
      :title="editingId ? '编辑文章素材' : '新建文章素材'"
      style="width: 760px"
    >
      <n-form label-placement="top">
        <n-form-item label="标题（必填）" required><n-input v-model:value="articleForm.title" /></n-form-item>
        <n-form-item label="描述"><n-input v-model:value="articleForm.description" type="textarea" :rows="2" /></n-form-item>
        <n-form-item label="AI 摘要">
          <div class="ai-summary-row">
            <n-input v-model:value="articleForm.aiSummary" type="textarea" :rows="2" />
            <n-button size="tiny" :loading="summarizing" @click="generateSummary">AI 生成摘要</n-button>
          </div>
        </n-form-item>
        <n-form-item label="正文（必填）" required>
          <rich-text-editor v-model="articleForm.body" placeholder="输入或粘贴文章正文，支持标题、加粗、列表与图片混排…" />
        </n-form-item>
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
          <div class="uploaded-files">
            <div v-for="f in packForm.files" :key="f.id" class="upload-thumb-wrap">
              <n-image :src="f.url" width="64" height="64" object-fit="cover" class="upload-thumb" />
              <button class="upload-thumb-remove" @click="packForm.files = packForm.files.filter((x) => x.id !== f.id)" title="移除">&times;</button>
            </div>
            <n-upload multiple :show-file-list="false" @update:file-list="handleUpload">
              <div class="upload-add-btn" title="上传文件">+</div>
            </n-upload>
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
/* ============================================
   模块栏 — Figma: 78% 毛玻璃 + 集成搜索栏
   ============================================ */
.module-bar {
  margin-bottom: 16px;
  padding: 15.8px;
  background: var(--vs-glass-78);
  backdrop-filter: var(--vs-glass-blur);
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  box-shadow: var(--vs-shadow-sm);
}

.module-bar-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}

.module-bar-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.module-index {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--vs-primary);
  border-radius: var(--vs-radius);
  font-family: ui-monospace, monospace;
  font-weight: 700;
  font-size: 12px;
  color: #fff;
  flex-shrink: 0;
}

.module-bar-text h1 {
  font-size: 19px;
  font-weight: 700;
  color: var(--vs-text);
  line-height: 1.2;
}

.module-bar-desc {
  margin-top: 3px;
  font-size: 12px;
  font-weight: 400;
  color: var(--vs-text-secondary);
}

.module-bar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

/* 搜索栏 — Figma: searchbar row inside module bar */
.searchbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.search-input {
  flex: 1;
  min-width: 220px;
}

.search-select {
  width: 130px;
}

/* ============================================
   卡片网格
   ============================================ */
.material-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
  margin-bottom: 16px;
}

.material-grid.is-list {
  grid-template-columns: 1fr;
}

/* ============================================
   素材卡片
   ============================================ */
.record-card {
  background: var(--vs-surface);
  border: 1px solid var(--vs-border-card);
  border-radius: calc(var(--vs-radius) + 2px);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow: hidden;
  min-width: 0;
}

/* 标题（媒体包用；文章素材标题在封面上） */
.record-title strong {
  font-size: 16px;
  font-weight: 700;
  color: var(--vs-text);
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 文章素材封面块：16:10 主导，标题/类型浮在底部渐变上 */
.cover-block {
  position: relative;
  aspect-ratio: 16 / 10;
  border-radius: var(--vs-radius);
  overflow: hidden;
  flex-shrink: 0;
  background: var(--vs-primary);
}

.cover-block .cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    radial-gradient(circle at 75% 20%, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0) 45%),
    linear-gradient(135deg, #8ba58f 0%, #a3b9a6 40%, #7d967f 100%);
}

.placeholder-badge {
  font-family: ui-monospace, monospace;
  font-weight: 700;
  font-size: 18px;
  letter-spacing: 2px;
  color: rgba(255, 255, 255, 0.92);
  background: rgba(255, 255, 255, 0.18);
  padding: 5px 12px;
  border-radius: 8px;
}

.cover-overlay {
  position: absolute;
  inset: auto 0 0 0;
  padding: 26px 12px 10px;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.78) 0%, rgba(0, 0, 0, 0) 78%);
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: opacity 0.18s ease;
  pointer-events: none;
}
.cover-summary {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 8px;
  padding: 14px;
  color: #fff;
  background:
    linear-gradient(to top, rgba(20, 28, 22, 0.92) 0%, rgba(20, 28, 22, 0.76) 56%, rgba(20, 28, 22, 0.32) 100%),
    radial-gradient(circle at 20% 12%, rgba(255, 255, 255, 0.16), transparent 34%);
  opacity: 0;
  transform: translateY(8px);
  transition: opacity 0.18s ease, transform 0.18s ease;
  pointer-events: none;
}

.record-card:hover .cover-summary {
  opacity: 1;
  transform: translateY(0);
}

/* 网格模式：hover 时摘要层全卡遮罩（inset:0 铺满），摘要内容从顶部排布；
   标题 z-index 5 浮于遮罩（z-index 4）之上，标题与摘要同处遮罩层内。
   16/10 封面高度有限，压缩底部标题区（80px）、摘要限 3 行完整展示，避免被裁 */
.material-grid:not(.is-list) .cover-summary {
  justify-content: flex-start;
  padding-bottom: 80px;
  overflow: hidden;
}

.material-grid:not(.is-list) .cover-summary p {
  -webkit-line-clamp: 3;
}

.summary-label {
  align-self: flex-start;
  padding: 2px 8px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  color: rgba(255, 255, 255, 0.88);
  font-size: 11px;
  line-height: 1.5;
}

.cover-summary p {
  margin: 0;
  color: rgba(255, 255, 255, 0.94);
  font-size: 13px;
  line-height: 1.68;
  letter-spacing: 0.01em;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.36);
  display: -webkit-box;
  -webkit-line-clamp: 5;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.cover-type-tag {
  align-self: flex-start;
  font-size: 11px;
  line-height: 1.6;
  color: #fff;
  background: rgba(255, 255, 255, 0.22);
  border-radius: 999px;
  padding: 0 8px;
}

.cover-title {
  position: relative;
  z-index: 5; /* 浮于摘要遮罩层（z-index 4）之上，hover 时标题仍可见 */
  font-size: 15px;
  font-weight: 700;
  line-height: 1.35;
  color: #fff;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 预览块 */
.preview-block {
  border-radius: var(--vs-radius);
  overflow: hidden;
  position: relative;
}

.preview-media {
  /* 与文章素材封面块（cover-block）一致：无边框无底色，仅圆角裁切 */
}

.media-thumbs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
  padding: 8px;
  /* 与文章素材封面块（16/10）同高，媒体包卡片整体高度与文章卡片一致 */
  aspect-ratio: 16 / 10;
}

.media-thumb {
  aspect-ratio: 1;
  border: 1px solid #E0D8CA;
  border-radius: 7px;
  overflow: hidden;
  background: radial-gradient(circle at 70% 25%, rgba(99, 118, 99, 0.16) 0%, rgba(99, 118, 99, 0) 42%), #F6F1E7;
}

.media-thumb.more {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--vs-bg);
  color: var(--vs-text-secondary);
  font-size: 13px;
  font-weight: 700;
}

.media-thumb.placeholder {
  border-style: dashed;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.5), rgba(246, 241, 231, 0.84)),
    radial-gradient(circle at 70% 25%, rgba(99, 118, 99, 0.1), transparent 42%);
}

.preview-media.is-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 168px;
  color: var(--vs-text-secondary);
  background:
    radial-gradient(circle at 65% 24%, rgba(99, 118, 99, 0.14), transparent 42%),
    #FBF8F0;
  font-size: 13px;
}

/* 文章正文短摘要 */
.article-excerpt {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: #625C50;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 描述 */
.record-desc {
  font-size: 13px;
  line-height: 1.55;
  color: var(--vs-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 元信息 — Figma: 双列网格 */
.record-meta {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 12px;
  font-size: 12px;
  font-weight: 400;
  color: var(--vs-text-secondary);
  line-height: 1.33;
}

.record-meta span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 底部工具栏 */
.record-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding-top: 4px;
}

/* 网格模式：操作栏紧贴卡片底部（flex 列布局下 margin-top:auto 推到底） */
.material-grid:not(.is-list) .record-toolbar {
  margin-top: auto;
}

.material-grid.is-list .record-card {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr) auto;
  grid-template-areas:
    "cover title toolbar"
    "cover summary toolbar"
    "cover meta toolbar";
  align-items: center;
  gap: 12px 16px;
  min-height: 150px;
  padding: 12px;
}

/* 列表模式：摘要不再叠在封面图上，改为封面右侧独立展示 */
.material-grid.is-list .cover-summary {
  display: none;
}

.list-summary {
  grid-area: summary;
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--vs-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.material-grid.is-list .cover-block,
.material-grid.is-list .preview-block {
  grid-area: cover;
  width: 220px;
  height: 126px;
  aspect-ratio: auto;
}

.material-grid.is-list .media-thumbs {
  height: 100%;
  aspect-ratio: auto;
  gap: 4px;
  padding: 6px;
}

.material-grid.is-list .preview-media.is-empty {
  min-height: 0;
}

.material-grid.is-list .record-title {
  grid-area: title;
  min-width: 0;
  align-self: end;
}

.material-grid.is-list .record-title strong {
  -webkit-line-clamp: 2;
  line-height: 1.35;
}

.material-grid.is-list .record-meta {
  grid-area: meta;
  display: flex;
  flex-wrap: wrap;
  align-self: start;
  min-width: 0;
}

.material-grid.is-list .record-toolbar {
  grid-area: toolbar;
  justify-content: flex-end;
  align-self: center;
  padding-top: 0;
  flex-shrink: 0;
}

.material-grid.is-list .cover-overlay {
  padding: 28px 12px 10px;
}

@media (max-width: 900px) {
  .material-grid.is-list .record-card {
    display: flex;
    flex-direction: column;
  }

  .material-grid.is-list .cover-block,
  .material-grid.is-list .preview-block {
    width: 100%;
    height: auto;
    aspect-ratio: 16 / 10;
  }

  .material-grid.is-list .record-toolbar {
    justify-content: flex-start;
  }
}

/* 编辑按钮 — 白底 + Moon Mist 边框 */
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

/* 删除按钮 — Sazerac 底 + Twine 边框 + Russet 文字 */
:deep(.btn-danger.n-button) {
  background: #FFF4DF;
  border: 1px solid #C59860;
  color: #815219;
  border-radius: var(--vs-radius);
}

:deep(.btn-danger.n-button:hover) {
  background: #FFE8C0;
}

/* ============================================
   弹窗
   ============================================ */
.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.uploaded-files {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
}

.upload-thumb-wrap {
  position: relative;
  display: inline-flex;
  border-radius: 6px;
  overflow: visible;
}

.upload-thumb {
  border-radius: 6px;
  border: 1px solid var(--vs-border-card);
}

.upload-thumb-remove {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--vs-border);
  border-radius: 50%;
  background: #fff;
  color: var(--vs-text-secondary);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
  box-shadow: 0 1px 3px rgba(0,0,0,0.1);
}

.upload-thumb-remove:hover {
  background: #e74c3c;
  border-color: #e74c3c;
  color: #fff;
}

.upload-add-btn {
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px dashed var(--vs-border);
  border-radius: 6px;
  color: var(--vs-text-muted);
  font-size: 28px;
  font-weight: 300;
  cursor: pointer;
  transition: all 0.15s;
  background: transparent;
}

.upload-add-btn:hover {
  border-color: var(--vs-primary);
  color: var(--vs-primary);
  background: var(--vs-primary-soft);
}

.ai-summary-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
}

.ai-summary-row .n-input {
  flex: 1;
}
</style>
