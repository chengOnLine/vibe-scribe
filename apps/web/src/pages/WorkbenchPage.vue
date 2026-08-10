<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NEmpty,
  NImage,
  NInput,
  NPopconfirm,
  NSpin,
  NUpload,
  type UploadFileInfo,
} from 'naive-ui'
import StatusBadge from '@/components/common/StatusBadge.vue'
import TagInput from '@/components/common/TagInput.vue'
import RichTextEditor from '@/components/common/RichTextEditor.vue'
import { plainTextToHtml } from '@/utils/richText'
import { workbenchApi } from '@/services/workbench.api'
import { materialApi, uploadApi } from '@/services/material.api'
import { articleApi } from '@/services/article.api'
import type { Article, ArticleMaterialView, Material, MediaFile, WorkbenchArticle } from '@vibe-scribe/shared'

const route = useRoute()
const router = useRouter()
const message = useMessage()

const articleId = computed(() => (route.params.articleId as string) ?? '')
const isArchived = computed(() => article.value?.status === 'archived')
const loading = ref(false)
const generating = ref(false)
const saving = ref(false)
const article = ref<Article | null>(null)
const referencedMaterials = ref<ArticleMaterialView[]>([])
const coverImages = ref<MediaFile[]>([])

const form = reactive({
  title: '',
  body: '',
  summary: '',
  tags: [] as string[],
})

// ============================================
// 素材面板（左侧）：懒加载素材库
// ============================================
const materials = ref<Material[]>([])
const materialLoading = ref(false)
const materialPage = ref(1)
const materialTotal = ref(0)
const materialHasMore = ref(true)
const materialSentinel = ref<HTMLElement | null>(null)
const expandedMaterialId = ref<string | null>(null)
let materialObserver: IntersectionObserver | null = null

async function fetchMaterials(append = false) {
  materialLoading.value = true
  try {
    const res = await materialApi.list({ page: materialPage.value, pageSize: 20 })
    const data = res.data as { items: Material[]; total: number }
    if (append) {
      materials.value = [...materials.value, ...data.items]
    } else {
      materials.value = data.items
    }
    materialTotal.value = data.total
    materialHasMore.value = materials.value.length < data.total
  } finally {
    materialLoading.value = false
  }
}

function setupMaterialObserver() {
  if (!materialSentinel.value) return
  materialObserver = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting && materialHasMore.value && !materialLoading.value) {
        materialPage.value += 1
        fetchMaterials(true)
      }
    },
    { rootMargin: '200px' },
  )
  materialObserver.observe(materialSentinel.value)
}

function isReferenced(materialId: string) {
  return referencedMaterials.value.some((m) => m.materialId === materialId)
}

async function toggleReference(mat: Material) {
  if (isReferenced(mat.id)) {
    await workbenchApi.removeMaterial(articleId.value, mat.id)
    referencedMaterials.value = referencedMaterials.value.filter((m) => m.materialId !== mat.id)
  } else {
    const res = await workbenchApi.addMaterials(articleId.value, [mat.id])
    const data = res.data as { referencedMaterials: ArticleMaterialView[] }
    referencedMaterials.value = data.referencedMaterials ?? referencedMaterials.value
  }
}

function toggleMaterialDetail(id: string) {
  expandedMaterialId.value = expandedMaterialId.value === id ? null : id
}

// ============================================
// 封面选图：内联展开（替代弹窗）
// ============================================
const coverPickerOpen = ref(false)
const mediaPacks = ref<{ id: string; title: string; images: MediaFile[] }[]>([])
const selectedCoverIds = ref<string[]>([])
const activePackId = ref<string | null>(null)

async function openCoverPicker() {
  // 每次打开都重置为当前封面状态
  selectedCoverIds.value = coverImages.value.map((c) => c.id)
  mediaPacks.value = []
  activePackId.value = null
  coverPickerOpen.value = true
  const res = await materialApi.list({ page: 1, pageSize: 50, type: 'media_pack' })
  const packs = (res.data as { items: { id: string; title: string; mediaFiles?: MediaFile[] }[] }).items
  mediaPacks.value = packs.map((p) => ({
    id: p.id,
    title: p.title,
    images: (p.mediaFiles ?? []).filter((f) => f.kind === 'image'),
  }))
  activePackId.value = mediaPacks.value[0]?.id ?? null
}

function selectPack(packId: string) {
  activePackId.value = packId
}

function toggleCover(id: string) {
  const idx = selectedCoverIds.value.indexOf(id)
  if (idx >= 0) selectedCoverIds.value.splice(idx, 1)
  else if (selectedCoverIds.value.length < 6) selectedCoverIds.value.push(id)
}

async function confirmCoverSelection() {
  if (selectedCoverIds.value.length > 6) {
    return message.error('封面最多 6 张')
  }
  const result = await workbenchApi.setCoverImages(articleId.value, selectedCoverIds.value)
  coverImages.value = (result.data as WorkbenchArticle).coverImages ?? []
  coverPickerOpen.value = false
  message.success('封面已更新')
}

function cancelCoverPicker() {
  coverPickerOpen.value = false
  mediaPacks.value = []
  activePackId.value = null
  selectedCoverIds.value = []
}

const activePack = computed(() => mediaPacks.value.find((p) => p.id === activePackId.value))

// ============================================
// 原有核心逻辑
// ============================================
let debounceTimer: ReturnType<typeof setTimeout> | null = null

async function loadArticle() {
  if (!articleId.value) return
  loading.value = true
  try {
    const res = await workbenchApi.get(articleId.value)
    const data = res.data as WorkbenchArticle
    article.value = data.article
    referencedMaterials.value = data.referencedMaterials ?? []
    coverImages.value = data.coverImages ?? []
    Object.assign(form, {
      title: data.article.title ?? '',
      // 历史纯文本正文兼容为富文本 HTML，旧文章换行正常渲染
      body: plainTextToHtml(data.article.body ?? ''),
      summary: data.article.summary ?? '',
      tags: data.article.tags ?? [],
    })
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

async function createNew() {
  const res = await workbenchApi.create({})
  const data = res.data as { articleId: string }
  router.replace(`/workbench/${data.articleId}`)
  await loadArticle()
}

async function autoSave() {
  if (!articleId.value) return
  saving.value = true
  try {
    const res = await workbenchApi.save(articleId.value, { ...form })
    const data = res.data as WorkbenchArticle
    article.value = data.article
  } finally {
    saving.value = false
  }
}

watch(
  () => [form.title, form.body, form.summary, JSON.stringify(form.tags)],
  () => {
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = setTimeout(autoSave, 1000)
  },
)

async function saveDraft() {
  if (!articleId.value) return
  const res = await workbenchApi.saveDraft(articleId.value, { ...form })
  article.value = (res.data as WorkbenchArticle).article
  message.success('已保存为草稿')
}

async function complete() {
  if (!articleId.value) return
  try {
    const res = await workbenchApi.complete(articleId.value, { ...form })
    article.value = (res.data as WorkbenchArticle).article
    message.success('已标记完成')
  } catch (e) {
    message.error((e as Error).message)
  }
}

async function archive() {
  if (!articleId.value) return
  const res = await articleApi.archive(articleId.value)
  article.value = res.data as Article
  message.success('已归档')
}

async function restore() {
  if (!articleId.value) return
  const res = await articleApi.restore(articleId.value)
  article.value = res.data as Article
  message.success('已恢复')
}

async function generate() {
  if (!articleId.value) return
  generating.value = true
  try {
    const res = await workbenchApi.generate(articleId.value, {})
    const data = res.data as {
      title: string
      body: string
      summary: string
      keywords: string[]
      degraded?: boolean
    }
    Object.assign(form, {
      title: data.title,
      body: data.body,
      summary: data.summary || form.summary,
      tags: data.keywords?.length ? data.keywords : form.tags,
    })
    // 无可用模型或全部候选模型调用失败时降级为规则占位草稿，需明确告知用户
    if (data.degraded) {
      message.warning('AI 服务暂不可用，已生成占位草稿，请手动修改或稍后重试')
    } else {
      message.success('已生成初稿，请确认后保存')
    }
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    generating.value = false
  }
}

async function removeMaterial(materialId: string) {
  await workbenchApi.removeMaterial(articleId.value, materialId)
  referencedMaterials.value = referencedMaterials.value.filter((m) => m.materialId !== materialId)
  message.success('已移除引用')
}

async function handleCoverUpload(files: UploadFileInfo[]) {
  const file = files[files.length - 1]?.file
  if (!file || !articleId.value) return
  try {
    const res = await uploadApi.upload(file)
    const media = res.data as { id: string }
    const newIds = [...coverImages.value.map((c) => c.id), media.id].slice(0, 6)
    const result = await workbenchApi.setCoverImages(articleId.value, newIds)
    coverImages.value = (result.data as WorkbenchArticle).coverImages ?? []
    message.success('封面已更新')
  } catch (e) {
    message.error((e as Error).message)
  }
}

async function removeCoverImage(id: string) {
  const newIds = coverImages.value.map((c) => c.id).filter((i) => i !== id)
  const result = await workbenchApi.setCoverImages(articleId.value, newIds)
  coverImages.value = (result.data as WorkbenchArticle).coverImages ?? []
}

// ============================================
// 封面拖拽排序 (HTML5 DnD)
// ============================================
const dragIndex = ref<number | null>(null)
const dragOverIndex = ref<number | null>(null)

function onDragStart(idx: number, e: DragEvent) {
  if (isArchived.value) return
  dragIndex.value = idx
  e.dataTransfer!.effectAllowed = 'move'
  e.dataTransfer!.setData('text/plain', String(idx))
}

function onDragOver(idx: number) {
  if (dragIndex.value === null || dragIndex.value === idx) return
  dragOverIndex.value = idx
}

function onDragLeave() {
  dragOverIndex.value = null
}

async function onDrop(idx: number) {
  dragOverIndex.value = null
  if (dragIndex.value === null || dragIndex.value === idx) return
  const from = dragIndex.value
  dragIndex.value = null
  // 乐观更新本地顺序，拖拽即时生效；服务端失败时按响应回滚
  const localOrder = [...coverImages.value]
  const [moved] = localOrder.splice(from, 1)
  localOrder.splice(idx, 0, moved)
  coverImages.value = localOrder
  const newIds = localOrder.map((c) => c.id)
  const result = await workbenchApi.setCoverImages(articleId.value, newIds)
  coverImages.value = (result.data as WorkbenchArticle).coverImages ?? localOrder
}

function onDragEnd() {
  dragIndex.value = null
  dragOverIndex.value = null
}

onMounted(async () => {
  if (!articleId.value) {
    await createNew()
  } else {
    await loadArticle()
  }
  fetchMaterials()
  setupMaterialObserver()
})

onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer)
  materialObserver?.disconnect()
})
</script>

<template>
  <div class="wb-standalone">
    <template v-if="loading">
      <n-spin />
    </template>
    <template v-else-if="article">
      <!-- 模块栏 -->
      <div class="module-bar">
        <div class="module-bar-row">
          <div class="module-bar-title">
            <span class="module-index">03</span>
            <div class="module-bar-text">
              <h1>创作工作台</h1>
              <p class="module-bar-status">
                <status-badge :status="article.status" />
                <span>引用素材 {{ referencedMaterials.length }} 条</span>
                <span>封面 {{ coverImages.length }} 张</span>
                <span v-if="saving" class="save-hint">保存中…</span>
                <span v-else class="save-hint">已自动保存</span>
              </p>
            </div>
          </div>
          <div class="module-bar-actions">
            <template v-if="!isArchived">
              <n-button size="small" type="primary" :loading="generating" @click="generate">AI 一键生成</n-button>
              <n-button class="btn-outline" size="small" @click="saveDraft">保存为草稿</n-button>
              <n-button class="btn-outline" size="small" @click="complete">标记已完成</n-button>
              <n-popconfirm @positive-click="archive">
                <template #trigger>
                  <n-button class="btn-outline" size="small">归档</n-button>
                </template>
                归档后可在文章管理恢复，确认归档？
              </n-popconfirm>
            </template>
            <n-button v-else size="small" type="primary" @click="restore">恢复</n-button>
          </div>
        </div>
      </div>

      <!-- 双面板 -->
      <div class="wb-grid">
        <!-- 左侧：素材面板 -->
        <aside class="surface materials-surface">
          <div class="surface-head">
            <h2>素材</h2>
          </div>
          <div class="surface-body material-panel">
            <!-- 已引用列表 -->
            <div v-if="referencedMaterials.length" class="ref-section">
              <div class="ref-section-title">已引用 · {{ referencedMaterials.length }}</div>
              <div class="ref-list">
                <div
                  v-for="m in referencedMaterials"
                  :key="m.materialId"
                  :class="['ref-item', { expanded: expandedMaterialId === m.materialId }]"
                >
                  <div class="ref-item-row" @click="toggleMaterialDetail(m.materialId)">
                    <span class="ref-item-title">{{ m.title }}</span>
                    <button v-if="!isArchived" class="ref-remove-btn" @click.stop="removeMaterial(m.materialId)" title="移除引用">&times;</button>
                  </div>
                  <p v-if="expandedMaterialId === m.materialId && m.summary" class="ref-item-detail">
                    {{ m.summary }}
                  </p>
                </div>
              </div>
            </div>

            <!-- 素材库（懒加载） -->
            <div class="lib-section">
              <div class="ref-section-title">素材库</div>
              <div class="lib-list">
                <div
                  v-for="mat in materials"
                  :key="mat.id"
                  :class="['lib-item', { 'is-referenced': isReferenced(mat.id), expanded: expandedMaterialId === mat.id }]"
                >
                  <div class="lib-item-row">
                    <div class="lib-item-info" @click="toggleMaterialDetail(mat.id)">
                      <span class="lib-item-title">{{ mat.title }}</span>
                      <span class="lib-item-type">{{ mat.type === 'article' ? '文章' : '媒体包' }}</span>
                    </div>
                    <button
                      v-if="!isArchived"
                      :class="['lib-add-btn', { added: isReferenced(mat.id) }]"
                      @click="toggleReference(mat)"
                    >
                      {{ isReferenced(mat.id) ? '✓' : '+' }}
                    </button>
                  </div>
                  <p v-if="expandedMaterialId === mat.id" class="lib-item-detail">
                    {{ mat.aiSummary || mat.description || (mat.body ? mat.body.slice(0, 200) : '暂无描述') }}
                  </p>
                </div>
                <div ref="materialSentinel" class="lib-sentinel">
                  <n-spin v-if="materialHasMore" size="small" />
                  <span v-else-if="materials.length" class="sentinel-text">已加载全部</span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        <!-- 右侧：内容面板 -->
        <section class="surface content-surface">
          <div class="surface-head">
            <h2>内容</h2>
          </div>
          <div class="surface-body">
            <!-- 文章标题 -->
            <div class="field">
              <label>文章标题</label>
              <n-input v-model:value="form.title" placeholder="输入文章标题" class="title-input" :disabled="isArchived" />
            </div>

            <!-- 封面图片（内联选图） -->
            <div class="image-picker">
              <div class="image-picker-head">
                <div class="image-picker-info">
                  <span class="image-picker-title">封面图片</span>
                  <span class="image-picker-hint">最多 6 张，可本地上传或从素材库选择。</span>
                </div>
                <div v-if="!isArchived" class="image-picker-actions">
                  <n-upload :show-file-list="false" @update:file-list="handleCoverUpload">
                    <n-button size="small">上传/选择封面</n-button>
                  </n-upload>
                  <n-button size="small" @click="openCoverPicker">从素材库选图</n-button>
                </div>
              </div>

              <!-- 已选封面缩略图 -->
              <div v-if="coverImages.length" class="image-picker-thumbs">
                <div
                  v-for="(img, idx) in coverImages"
                  :key="img.id"
                  :class="['cover-thumb-wrap', { 'is-dragging': dragIndex === idx, 'is-over': dragOverIndex === idx }]"
                  :draggable="!isArchived"
                  @dragstart="onDragStart(idx, $event)"
                  @dragover.prevent="onDragOver(idx)"
                  @dragleave="onDragLeave"
                  @drop="onDrop(idx)"
                  @dragend="onDragEnd"
                >
                  <n-image
                    :src="img.url"
                    width="80"
                    height="60"
                    object-fit="cover"
                    class="cover-thumb"
                  />
                  <button v-if="!isArchived" class="cover-thumb-remove" @click="removeCoverImage(img.id)" title="移除封面">&times;</button>
                </div>
              </div>
              <div v-else class="image-picker-empty">暂无封面图片。</div>

              <!-- 内联选图面板 -->
              <div v-if="coverPickerOpen" class="cover-picker-inline">
                <div class="cover-picker-divider" />
                <div class="cover-picker-layout">
                  <!-- 媒体包列表 -->
                  <div class="pack-list">
                    <div class="pack-list-label">选择媒体包</div>
                    <div
                      v-for="pack in mediaPacks"
                      :key="pack.id"
                      :class="['pack-item', { active: activePackId === pack.id }]"
                      @click="selectPack(pack.id)"
                    >
                      <span class="pack-item-title">{{ pack.title }}</span>
                      <span class="pack-item-count">{{ pack.images.length }} 图</span>
                    </div>
                    <n-empty v-if="!mediaPacks.length" description="暂无媒体包" size="small" />
                  </div>
                  <!-- 图片网格 -->
                  <div class="image-grid">
                    <template v-if="activePack && activePack.images.length">
                      <div
                        v-for="img in activePack.images"
                        :key="img.id"
                        :class="['image-item', { 'is-selected': selectedCoverIds.includes(img.id) }]"
                        @click="toggleCover(img.id)"
                      >
                        <n-image :src="img.url" width="100%" height="100%" object-fit="cover" preview-disabled />
                        <span v-if="selectedCoverIds.includes(img.id)" class="image-check">✓</span>
                      </div>
                    </template>
                    <n-empty v-else description="该媒体包无图片" size="small" />
                  </div>
                </div>
                <div class="cover-picker-footer">
                  <span class="cover-count">已选 {{ selectedCoverIds.length }}/6</span>
                  <n-button size="small" @click="cancelCoverPicker">取消</n-button>
                  <n-button size="small" type="primary" @click="confirmCoverSelection">确认选图</n-button>
                </div>
              </div>
            </div>

            <!-- 正文内容（富文本） -->
            <div class="field editor-field">
              <label>正文内容</label>
              <rich-text-editor v-model="form.body" :disabled="isArchived" />
            </div>

            <!-- 关键词 / 标签 -->
            <div class="tag-section">
              <span class="tag-label">关键词 / 标签</span>
              <tag-input v-model:model-value="form.tags" placeholder="输入后按 Enter 确认" :disabled="isArchived" />
            </div>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* ============================================
   独立页面容器：整页固定视口高度，仅内部面板滚动
   ============================================ */
.wb-standalone {
  height: 100vh;
  overflow: hidden;
  padding: var(--vs-content-padding);
  max-width: 1280px;
  margin: 0 auto;
  background: var(--vs-bg);
  display: flex;
  flex-direction: column;
}

/* ============================================
   模块栏
   ============================================ */
.module-bar {
  flex-shrink: 0;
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

.module-bar-status {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 3px;
  font-size: 12px;
  font-weight: 400;
  color: var(--vs-text-secondary);
}

.save-hint { color: var(--vs-text-muted); }

.module-bar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

/* ============================================
   双面板：占满视口剩余高度，各自内部滚动
   ============================================ */
.wb-grid {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 16px;
  align-items: stretch;
}

.surface {
  background: var(--vs-glass-84);
  backdrop-filter: var(--vs-glass-blur);
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  box-shadow: var(--vs-shadow-md);
}

.materials-surface {
  width: 300px;
  flex-shrink: 0;
  overflow-y: auto;
}

.content-surface {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.surface-head {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 16px 0;
}

.materials-surface .surface-head { padding-bottom: 14px; }
.content-surface .surface-head { padding: 16px 16px 14px; }

.surface-head h2 {
  font-size: 22px;
  font-weight: 700;
  color: var(--vs-text);
}

.surface-body {
  padding: 0 16px 16px;
}

.surface-body > * + * { margin-top: 11px; }

/* 内容面板正文区：滚动 + 列布局，富文本占满剩余高度 */
.content-surface .surface-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.editor-field {
  flex: 1;
  min-height: 320px;
  display: flex;
  flex-direction: column;
}

/* ============================================
   素材面板
   ============================================ */
.material-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ref-section-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--vs-text-secondary);
  margin-bottom: 8px;
  text-transform: uppercase;
}

/* 已引用列表 */
.ref-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ref-item {
  border: 1px solid var(--vs-primary-soft-border);
  border-radius: var(--vs-radius);
  padding: 8px 10px;
  background: var(--vs-primary-soft);
}

.ref-item-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
}

.ref-item-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--vs-text);
}

.ref-remove-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--vs-text-muted);
  font-size: 16px;
  cursor: pointer;
}

.ref-remove-btn:hover { background: var(--vs-border-light); color: var(--vs-text); }

.ref-item-detail {
  margin-top: 6px;
  font-size: 12px;
  color: var(--vs-text-secondary);
  line-height: 1.5;
}

/* 素材库列表 */
.lib-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.lib-item {
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius);
  padding: 8px 10px;
  cursor: default;
}

.lib-item.is-referenced {
  border-color: var(--vs-primary-soft-border);
  background: var(--vs-primary-soft);
}

.lib-item-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.lib-item-info {
  flex: 1;
  min-width: 0;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.lib-item-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--vs-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lib-item-type {
  font-size: 10px;
  color: var(--vs-text-muted);
}

.lib-add-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: 1px solid var(--vs-border);
  border-radius: 50%;
  background: #fff;
  color: var(--vs-primary);
  font-size: 16px;
  cursor: pointer;
  flex-shrink: 0;
  margin-left: 8px;
}

.lib-add-btn:hover { border-color: var(--vs-primary); }
.lib-add-btn.added { background: var(--vs-primary); color: #fff; border-color: var(--vs-primary); }

.lib-item-detail {
  margin-top: 6px;
  font-size: 12px;
  color: var(--vs-text-secondary);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.lib-sentinel {
  display: flex;
  justify-content: center;
  padding: 8px 0;
}

.sentinel-text {
  font-size: 12px;
  color: var(--vs-text-muted);
}

/* ============================================
   字段组
   ============================================ */
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field > label {
  font-size: 12px;
  font-weight: 700;
  color: var(--vs-text-secondary);
}

:deep(.title-input .n-input__input-el) {
  font-size: 20px;
  font-weight: 700;
}

:deep(.body-textarea .n-input__textarea-el) {
  font-size: 16px;
  line-height: 1.75;
}

/* ============================================
   封面图片
   ============================================ */
.image-picker {
  background: #FFFDF8;
  border: 1px dashed var(--vs-border-light);
  border-radius: var(--vs-radius-lg);
  padding: 12px;
}

.image-picker-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.image-picker-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.image-picker-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--vs-text);
}

.image-picker-hint {
  font-size: 12px;
  font-weight: 400;
  color: var(--vs-text-secondary);
}

.image-picker-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.image-picker-empty {
  font-size: 12px;
  color: var(--vs-text-secondary);
}

.image-picker-thumbs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.cover-thumb-wrap {
  position: relative;
  display: inline-flex;
  border-radius: var(--vs-radius);
  overflow: visible;
  cursor: grab;
  transition: opacity 0.15s, transform 0.15s;
}

.cover-thumb-wrap:active { cursor: grabbing; }
.cover-thumb-wrap.is-dragging { opacity: 0.4; }
.cover-thumb-wrap.is-over { transform: translateX(4px); }

.cover-thumb-wrap.is-over::before {
  content: '';
  position: absolute;
  left: -5px;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--vs-primary);
  border-radius: 1px;
  z-index: 3;
}

.cover-thumb {
  border-radius: var(--vs-radius);
}

.cover-thumb-remove {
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
  z-index: 4;
}

.cover-thumb-remove:hover {
  background: #e74c3c;
  border-color: #e74c3c;
  color: #fff;
}

/* 内联选图面板 */
.cover-picker-inline {
  margin-top: 8px;
}

.cover-picker-divider {
  border-top: 1px solid var(--vs-border);
  margin-bottom: 10px;
}

.cover-picker-layout {
  display: flex;
  gap: 12px;
  min-height: 200px;
}

.pack-list {
  width: 150px;
  flex-shrink: 0;
  max-height: 300px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pack-list-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--vs-text-muted);
  margin-bottom: 2px;
}

.pack-item {
  padding: 6px 8px;
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius);
  cursor: pointer;
  font-size: 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.pack-item:hover { border-color: var(--vs-primary); }
.pack-item.active { border-color: var(--vs-primary); background: var(--vs-primary-soft); }

.pack-item-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--vs-text);
}

.pack-item-count {
  font-size: 10px;
  color: var(--vs-text-muted);
  flex-shrink: 0;
  margin-left: 4px;
}

.image-grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(70px, 1fr));
  gap: 6px;
  align-content: start;
}

.image-item {
  position: relative;
  height: 56px;
  border: 2px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  overflow: hidden;
}

.image-item.is-selected {
  border-color: var(--vs-primary);
}

.image-check {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 16px;
  height: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--vs-primary);
  color: #fff;
  border-radius: 50%;
  font-size: 10px;
}

.cover-picker-footer {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--vs-border);
}

.cover-count {
  font-size: 12px;
  color: var(--vs-text-secondary);
  margin-right: auto;
}

/* ============================================
   关键词 / 标签
   ============================================ */
.tag-label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  color: var(--vs-text-secondary);
  margin-bottom: 7px;
}

/* 按钮 */
:deep(.btn-outline.n-button) {
  background: #fff;
  border: 1px solid var(--vs-border);
  color: var(--vs-text);
  border-radius: var(--vs-radius);
}
:deep(.btn-outline.n-button:hover) { border-color: var(--vs-primary); color: var(--vs-primary); }
</style>
