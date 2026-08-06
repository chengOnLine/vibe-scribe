<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NEmpty,
  NImage,
  NInput,
  NModal,
  NPopconfirm,
  NSpin,
  NUpload,
  type UploadFileInfo,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import StatusBadge from '@/components/common/StatusBadge.vue'
import TagInput from '@/components/common/TagInput.vue'
import { workbenchApi } from '@/services/workbench.api'
import { materialApi, uploadApi } from '@/services/material.api'
import { articleApi } from '@/services/article.api'
import type { Article, ArticleMaterialView, MediaFile, WorkbenchArticle } from '@vibe-scribe/shared'

const route = useRoute()
const router = useRouter()
const message = useMessage()

const articleId = computed(() => (route.params.articleId as string) ?? '')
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

// 封面选图
const coverPickerVisible = ref(false)
const mediaPacks = ref<{ id: string; title: string; images: MediaFile[] }[]>([])
const selectedCoverIds = ref<string[]>([])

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
      body: data.article.body ?? '',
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

/** 防抖自动保存 */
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

async function generate() {
  if (!articleId.value) return
  generating.value = true
  try {
    const res = await workbenchApi.generate(articleId.value, {})
    const data = res.data as { title: string; body: string; summary: string; keywords: string[] }
    Object.assign(form, {
      title: data.title,
      body: data.body,
      summary: data.summary || form.summary,
      tags: data.keywords?.length ? data.keywords : form.tags,
    })
    message.success('已生成初稿，请确认后保存')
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

/** 封面：本地上传 */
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

/** 封面：从素材库媒体包选图 */
async function openCoverPicker() {
  selectedCoverIds.value = coverImages.value.map((c) => c.id)
  const res = await materialApi.list({ page: 1, pageSize: 50, type: 'media_pack' })
  const packs = (res.data as { items: { id: string; title: string; mediaFiles?: MediaFile[] }[] }).items
  mediaPacks.value = packs.map((p) => ({
    id: p.id,
    title: p.title,
    images: (p.mediaFiles ?? []).filter((f) => f.kind === 'image'),
  }))
  coverPickerVisible.value = true
}

async function confirmCoverSelection() {
  if (selectedCoverIds.value.length > 6) {
    return message.error('封面最多 6 张')
  }
  const result = await workbenchApi.setCoverImages(articleId.value, selectedCoverIds.value)
  coverImages.value = (result.data as WorkbenchArticle).coverImages ?? []
  coverPickerVisible.value = false
  message.success('封面已更新')
}

function toggleCover(id: string) {
  const idx = selectedCoverIds.value.indexOf(id)
  if (idx >= 0) selectedCoverIds.value.splice(idx, 1)
  else selectedCoverIds.value.push(id)
}

onMounted(async () => {
  if (!articleId.value) {
    await createNew()
  } else {
    await loadArticle()
  }
})

onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer)
})
</script>

<template>
  <MainLayout>
    <template v-if="loading">
      <n-spin />
    </template>
    <template v-else-if="article">
      <div class="wb-top">
        <div class="wb-top-left">
          <ModuleHeader index="02" title="创作工作台" description="围绕单篇文章进行写作、AI 生成与版本管理" :meta="[]">
            <template #actions>
              <status-badge :status="article.status" />
              <span v-if="saving" class="save-hint">保存中…</span>
              <span v-else class="save-hint">已自动保存</span>
            </template>
          </ModuleHeader>
        </div>
        <div class="wb-top-actions">
          <n-button size="small" @click="saveDraft">保存为草稿</n-button>
          <n-button size="small" type="primary" @click="complete">标记已完成</n-button>
          <n-popconfirm v-if="article.status !== 'archived'" @positive-click="archive">
            <template #trigger>
              <n-button size="small">归档</n-button>
            </template>
            归档后可在文章管理恢复，确认归档？
          </n-popconfirm>
        </div>
      </div>

      <div class="wb-layout">
        <!-- 左侧引用素材 -->
        <aside class="wb-materials">
          <div class="wb-panel-title">
            素材 <span class="count">({{ referencedMaterials.length }})</span>
            <n-button size="tiny" quaternary @click="router.push('/materials')">素材库</n-button>
          </div>
          <div v-if="!referencedMaterials.length" class="wb-panel-empty">暂无引用素材</div>
          <div v-else class="wb-material-list">
            <div v-for="m in referencedMaterials" :key="m.materialId" class="wb-material-item">
              <div class="wb-material-title">{{ m.title }}</div>
              <p v-if="m.summary" class="wb-material-summary">{{ m.summary }}</p>
              <div class="wb-material-actions">
                <n-button size="tiny" quaternary type="primary" @click="router.push('/materials')">查看</n-button>
                <n-button size="tiny" quaternary type="error" @click="removeMaterial(m.materialId)">移除</n-button>
              </div>
            </div>
          </div>
        </aside>

        <!-- 正文编辑区 -->
        <section class="wb-editor">
          <n-input v-model:value="form.title" placeholder="文章标题" class="wb-title-input" />
          <div class="wb-cover">
            <div class="wb-panel-title">封面图片（最多 6 张）</div>
            <div class="wb-cover-row">
              <n-image v-for="img in coverImages" :key="img.id" :src="img.url" width="80" height="60" object-fit="cover" class="wb-cover-thumb" />
              <n-upload :show-file-list="false" @update:file-list="handleCoverUpload">
                <n-button size="tiny">上传</n-button>
              </n-upload>
              <n-button size="tiny" @click="openCoverPicker">从素材库选图</n-button>
            </div>
          </div>
          <n-input
            v-model:value="form.body"
            type="textarea"
            placeholder="正文…"
            :autosize="{ minRows: 18, maxRows: 40 }"
            class="wb-body-input"
          />
          <div class="wb-generate-row">
            <n-button type="primary" :loading="generating" @click="generate">
              AI 根据素材生成文章
            </n-button>
          </div>
          <div class="wb-tags">
            <span class="wb-panel-title">关键词/标签</span>
            <tag-input v-model:model-value="form.tags" />
          </div>
        </section>
      </div>

      <!-- 素材库选图弹窗 -->
      <n-modal v-model:show="coverPickerVisible" preset="card" title="从素材库选择封面图片" style="width: 640px">
        <div v-if="!mediaPacks.length" class="wb-panel-empty">暂无媒体包素材</div>
        <div v-else>
          <div v-for="pack in mediaPacks" :key="pack.id" class="cover-pack">
            <div class="cover-pack-title">{{ pack.title }}</div>
            <div class="cover-grid">
              <div
                v-for="img in pack.images"
                :key="img.id"
                :class="['cover-item', selectedCoverIds.includes(img.id) ? 'is-selected' : '']"
                @click="toggleCover(img.id)"
              >
                <n-image :src="img.url" width="90" height="70" object-fit="cover" preview-disabled />
              </div>
              <n-empty v-if="!pack.images.length" description="该媒体包无图片" size="small" />
            </div>
          </div>
        </div>
        <template #footer>
          <div class="modal-footer">
            <span class="cover-count">已选 {{ selectedCoverIds.length }}/6</span>
            <n-button @click="coverPickerVisible = false">取消</n-button>
            <n-button type="primary" @click="confirmCoverSelection">确认选图</n-button>
          </div>
        </template>
      </n-modal>
    </template>
  </MainLayout>
</template>

<style scoped>
.wb-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
.wb-top-actions { display: flex; gap: 8px; flex-shrink: 0; }
.save-hint { font-size: 12px; color: var(--vs-text-secondary); }
.wb-layout { display: flex; gap: 16px; align-items: flex-start; }
.wb-materials { width: 220px; flex-shrink: 0; border-right: 1px solid var(--vs-border); padding-right: 16px; }
.wb-editor { flex: 1; min-width: 0; }
.wb-panel-title { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 13px; margin-bottom: 8px; }
.count { color: var(--vs-text-secondary); font-weight: 400; }
.wb-panel-empty { font-size: 12px; color: var(--vs-text-secondary); padding: 8px 0; }
.wb-material-list { display: flex; flex-direction: column; gap: 8px; }
.wb-material-item { border: 1px solid var(--vs-border); border-radius: 6px; padding: 8px; }
.wb-material-title { font-size: 13px; font-weight: 500; }
.wb-material-summary { font-size: 12px; color: var(--vs-text-secondary); margin-top: 4px; }
.wb-material-actions { display: flex; justify-content: flex-end; gap: 4px; margin-top: 6px; }
.wb-title-input { font-size: 20px; font-weight: 600; margin-bottom: 12px; }
.wb-cover { margin-bottom: 12px; }
.wb-cover-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.wb-cover-thumb { border-radius: 4px; }
.wb-body-input { font-size: 15px; line-height: 1.8; }
.wb-generate-row { margin: 12px 0; }
.wb-tags { margin-top: 8px; }
.cover-pack { margin-bottom: 12px; }
.cover-pack-title { font-size: 13px; font-weight: 500; margin-bottom: 6px; }
.cover-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(90px, 1fr)); gap: 8px; }
.cover-item { border: 2px solid transparent; border-radius: 6px; cursor: pointer; padding: 2px; }
.cover-item.is-selected { border-color: var(--vs-primary); }
.modal-footer { display: flex; justify-content: flex-end; align-items: center; gap: 8px; }
.cover-count { font-size: 12px; color: var(--vs-text-secondary); }
</style>
