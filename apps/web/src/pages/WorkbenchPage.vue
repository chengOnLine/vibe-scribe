<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NSpin, type UploadFileInfo, useMessage } from 'naive-ui'
import WorkbenchHeader from '@/components/workbench/WorkbenchHeader.vue'
import ArticleSettingsPanel from '@/components/workbench/ArticleSettingsPanel.vue'
import MarkdownWorkspace from '@/components/workbench/MarkdownWorkspace.vue'
import AiAssistantPanel from '@/components/workbench/AiAssistantPanel.vue'
import RewriteReviewPane from '@/components/workbench/RewriteReviewPane.vue'
import MaterialCitationModal from '@/components/workbench/MaterialCitationModal.vue'
import CoverImageLibraryModal from '@/components/workbench/CoverImageLibraryModal.vue'
import { workbenchApi } from '@/services/workbench.api'
import { articleApi } from '@/services/article.api'
import { modelApi, styleApi } from '@/services/config.api'
import { uploadApi } from '@/services/material.api'
import { useWorkbenchAutosave } from '@/composables/useWorkbenchAutosave'
import {
  acceptedBlockIds,
  createReviewState,
  resolveReviewMarkdown,
  setAllDecisions,
  type ReviewDecisionMap,
} from '@/utils/rewriteReview'
import type {
  Article,
  ArticleAiMessage,
  ArticleMaterialView,
  ArticleRewriteProposal,
  MediaFile,
  ModelConfig,
  PageResult,
  StyleProfile,
  WorkbenchArticle,
  WorkbenchAssistantState,
} from '@vibe-scribe/shared'

const route = useRoute()
const router = useRouter()
const message = useMessage()

const articleId = computed(() => (route.params.articleId as string) ?? '')
const loading = ref(false)
const assistantLoading = ref(false)
const pendingInstruction = ref<string | null>(null)
const assistantFailure = ref<Pick<ArticleAiMessage, 'content' | 'errorMessage'> | null>(null)
let rewriteAbortController: AbortController | null = null
let rewriteRequestId = 0
const applyingProposal = ref(false)
const coverSaving = ref(false)
const article = ref<Article | null>(null)
const referencedMaterials = ref<ArticleMaterialView[]>([])
const coverImages = ref<MediaFile[]>([])
const assistant = ref<WorkbenchAssistantState>({ messages: [], pendingProposal: null })
const styles = ref<StyleProfile[]>([])
const models = ref<ModelConfig[]>([])
const selectedModelId = ref<string | null>(null)
const materialModalOpen = ref(false)
const coverLibraryOpen = ref(false)
const assistantCollapsed = ref(localStorage.getItem('workbench.ai.collapsed') === '1')
const previewCollapsed = ref(localStorage.getItem('workbench.preview.collapsed') === '1')
const headerCollapsed = ref(localStorage.getItem('workbench.header.collapsed') === '1')
const reviewDecisions = ref<ReviewDecisionMap>({})
const reviewOpen = ref(false)

const form = reactive({
  title: '',
  body: '',
  tags: [] as string[],
  styleId: null as string | null,
})

const isArchived = computed(() => article.value?.status === 'archived')
const characterCount = computed(() => form.body.length)
const reviewMarkdown = computed(() => {
  const blocks = assistant.value.pendingProposal?.diffBlocks ?? []
  return resolveReviewMarkdown(blocks, reviewDecisions.value)
})

const autosave = useWorkbenchAutosave(async () => {
  if (!articleId.value || isArchived.value) return
  const response = await workbenchApi.save(articleId.value, { ...form })
  article.value = response.data.article
}, 1000)

const headerProps = computed(() => ({
  status: article.value!.status,
  characterCount: characterCount.value,
  referenceCount: referencedMaterials.value.length,
  saveStatus: autosave.status.value,
  archived: isArchived.value,
}))

watch(
  () => [form.title, form.body, form.styleId, JSON.stringify(form.tags)],
  () => autosave.schedule(),
)

watch(isArchived, (archived) => {
  if (archived) autosave.pause('archived')
  else autosave.resume('archived')
})

watch(assistantCollapsed, (value) => {
  localStorage.setItem('workbench.ai.collapsed', value ? '1' : '0')
})

watch(previewCollapsed, (value) => {
  localStorage.setItem('workbench.preview.collapsed', value ? '1' : '0')
})

watch(headerCollapsed, (value) => {
  localStorage.setItem('workbench.header.collapsed', value ? '1' : '0')
})

async function createNew() {
  const response = await workbenchApi.create({})
  router.replace(`/workbench/${response.data.articleId}`)
  await loadArticle()
}

async function loadConfigs() {
  const [styleResponse, modelResponse] = await Promise.all([
    styleApi.list({ page: 1, pageSize: 100, status: 'active' }),
    modelApi.list({ page: 1, pageSize: 100, status: 'active' }),
  ])
  styles.value = (styleResponse.data as PageResult<StyleProfile>).items
  models.value = (modelResponse.data as PageResult<ModelConfig>).items
}

function hydrateWorkbench(data: WorkbenchArticle) {
  article.value = data.article
  referencedMaterials.value = data.referencedMaterials ?? []
  coverImages.value = data.coverImages ?? []
  Object.assign(form, {
    title: data.article.title ?? '',
    body: data.article.body ?? '',
    tags: data.article.tags ?? [],
    styleId: data.article.styleId ?? null,
  })
}

async function loadArticle() {
  if (!articleId.value) return
  loading.value = true
  autosave.pause('hydrate')
  try {
    const [workbenchResponse, assistantResponse] = await Promise.all([
      workbenchApi.get(articleId.value),
      workbenchApi.getAssistant(articleId.value),
      loadConfigs(),
    ])
    hydrateWorkbench(workbenchResponse.data)
    assistant.value = assistantResponse.data
    if (assistant.value.pendingProposal) {
      reviewDecisions.value = createReviewState(assistant.value.pendingProposal.diffBlocks)
      reviewOpen.value = true
    } else {
      reviewDecisions.value = {}
      reviewOpen.value = false
    }
  } catch (error) {
    message.error((error as Error).message)
  } finally {
    autosave.resume('hydrate')
    if (isArchived.value) autosave.pause('archived')
    loading.value = false
  }
}

async function reloadAssistant() {
  if (!articleId.value) return
  const response = await workbenchApi.getAssistant(articleId.value)
  assistant.value = response.data
  assistantFailure.value = null
}

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function saveDraft() {
  if (!articleId.value) return
  try {
    const response = await workbenchApi.saveDraft(articleId.value, { ...form })
    article.value = response.data.article
    message.success('已保存为草稿')
  } catch (error) {
    message.error((error as Error).message)
  }
}

async function complete() {
  if (!articleId.value) return
  try {
    const response = await workbenchApi.complete(articleId.value, { ...form })
    article.value = response.data.article
    message.success('已标记完成')
  } catch (error) {
    message.error((error as Error).message)
  }
}

async function archive() {
  if (!articleId.value) return
  try {
    const response = await articleApi.archive(articleId.value)
    article.value = response.data as Article
    message.success('已归档')
  } catch (error) {
    message.error((error as Error).message)
  }
}

async function restore() {
  if (!articleId.value) return
  try {
    const response = await articleApi.restore(articleId.value)
    article.value = response.data as Article
    message.success('已恢复')
  } catch (error) {
    message.error((error as Error).message)
  }
}

async function confirmMaterials(materialIds: string[]) {
  if (!articleId.value) return
  try {
    const currentIds = referencedMaterials.value.map((material) => material.materialId)
    const additions = materialIds.filter((id) => !currentIds.includes(id))
    const removals = currentIds.filter((id) => !materialIds.includes(id))
    if (additions.length) await workbenchApi.addMaterials(articleId.value, additions)
    await Promise.all(removals.map((id) => workbenchApi.removeMaterial(articleId.value, id)))
    materialModalOpen.value = false
    await loadArticle()
    message.success('引用素材已更新')
  } catch (error) {
    message.error((error as Error).message)
  }
}

async function handleCoverUpload(files: UploadFileInfo[]) {
  const file = files[files.length - 1]?.file
  if (!file || !articleId.value || isArchived.value) return
  try {
    const upload = await uploadApi.upload(file)
    const media = upload.data as { id: string }
    const ids = [...coverImages.value.map((image) => image.id), media.id].slice(0, 6)
    const response = await workbenchApi.setCoverImages(articleId.value, ids)
    coverImages.value = response.data.coverImages ?? []
    message.success('封面已更新')
  } catch (error) {
    message.error((error as Error).message)
  }
}

async function reorderCovers(orderedIds: string[]) {
  if (!articleId.value || isArchived.value) return
  try {
    const response = await workbenchApi.setCoverImages(articleId.value, orderedIds)
    coverImages.value = response.data.coverImages ?? []
  } catch (error) {
    message.error((error as Error).message)
  }
}

async function removeCover(id: string) {
  const ids = coverImages.value.map((image) => image.id).filter((imageId) => imageId !== id)
  await reorderCovers(ids)
}

async function saveCoverSelection(ids: string[]) {
  if (!articleId.value || isArchived.value) return
  coverSaving.value = true
  try {
    const response = await workbenchApi.setCoverImages(articleId.value, ids.slice(0, 6))
    coverImages.value = response.data.coverImages ?? []
    coverLibraryOpen.value = false
    message.success('封面已更新')
  } catch (error) {
    message.error((error as Error).message)
  } finally {
    coverSaving.value = false
  }
}

async function uploadMarkdownImages(files: File[], done: (urls: string[]) => void) {
  try {
    const responses = await Promise.all(files.map((file) => uploadApi.upload(file)))
    const urls = responses.map((response) => (response.data as { url: string }).url)
    done(urls)
  } catch (error) {
    message.error((error as Error).message)
  }
}

async function sendRewrite(instruction: string) {
  if (!articleId.value || assistantLoading.value || assistant.value.pendingProposal) return
  const requestId = ++rewriteRequestId
  const controller = new AbortController()
  rewriteAbortController = controller
  pendingInstruction.value = instruction
  assistantFailure.value = null
  assistantLoading.value = true
  try {
    await autosave.flush()
    const response = await workbenchApi.createRewriteProposal(articleId.value, {
      instruction,
      modelId: selectedModelId.value ?? undefined,
      baseBodyHash: await sha256(form.body.replace(/\r\n?/g, '\n').trim()),
    }, { signal: controller.signal })
    if (requestId !== rewriteRequestId || controller.signal.aborted) return
    const proposal = response.data as ArticleRewriteProposal
    assistant.value.pendingProposal = proposal
    reviewDecisions.value = createReviewState(proposal.diffBlocks)
    reviewOpen.value = true
    await reloadAssistant()
  } catch (error) {
    if (requestId !== rewriteRequestId || controller.signal.aborted) return
    try {
      await reloadAssistant()
    } catch {
      assistantFailure.value = {
        content: '本次改稿失败，请检查模型配置后重试。',
        errorMessage: (error as Error).message,
      }
    }
    message.error((error as Error).message)
  } finally {
    if (requestId === rewriteRequestId) {
      assistantLoading.value = false
      pendingInstruction.value = null
      rewriteAbortController = null
    }
  }
}

function stopRewrite() {
  if (!assistantLoading.value) return
  rewriteRequestId += 1
  rewriteAbortController?.abort()
  rewriteAbortController = null
  assistantLoading.value = false
  pendingInstruction.value = null
  message.info('已停止生成')
}

async function confirmRewrite() {
  const proposal = assistant.value.pendingProposal
  if (!articleId.value || !proposal) return
  applyingProposal.value = true
  autosave.pause('remote-apply')
  try {
    const response = await workbenchApi.applyRewriteProposal(articleId.value, proposal.id, {
      acceptedBlockIds: acceptedBlockIds(reviewDecisions.value),
      baseBodyHash: proposal.baseBodyHash,
    })
    hydrateWorkbench(response.data.workbench)
    assistant.value.pendingProposal = null
    reviewOpen.value = false
    await reloadAssistant()
    message.success('AI 修改已应用')
  } catch (error) {
    if ((error as Error & { code?: number }).code === 40900) {
      message.error('文章内容已变化，请刷新正文并重新生成提案')
    } else {
      message.error((error as Error).message)
    }
  } finally {
    autosave.resume('remote-apply')
    applyingProposal.value = false
  }
}

function decideBlock(id: string, decision: 'accepted' | 'rejected') {
  reviewDecisions.value = { ...reviewDecisions.value, [id]: decision }
}

function decideAllBlocks(decision: 'accepted' | 'rejected') {
  reviewDecisions.value = setAllDecisions(reviewDecisions.value, decision)
}

async function rejectCurrentProposal() {
  const proposal = assistant.value.pendingProposal
  if (!articleId.value || !proposal) return
  try {
    await workbenchApi.rejectRewriteProposal(articleId.value, proposal.id)
    assistant.value.pendingProposal = null
    reviewOpen.value = false
    await reloadAssistant()
    message.success('已拒绝 AI 提案')
  } catch (error) {
    message.error((error as Error).message)
  }
}

async function openProposal(proposalId: string) {
  if (!articleId.value) return
  try {
    const response = await workbenchApi.getRewriteProposal(articleId.value, proposalId)
    assistant.value.pendingProposal = response.data
    reviewDecisions.value = createReviewState(response.data.diffBlocks)
    reviewOpen.value = true
  } catch (error) {
    message.error((error as Error).message)
  }
}

onMounted(async () => {
  if (!articleId.value) {
    await createNew()
  } else {
    await loadArticle()
  }
})

onBeforeUnmount(() => {
  autosave.cancel()
  rewriteRequestId += 1
  rewriteAbortController?.abort()
  rewriteAbortController = null
})
</script>

<template>
  <main
    class="workbench-page"
    :class="{
      'assistant-collapsed': assistantCollapsed,
      'preview-collapsed': previewCollapsed,
    }"
  >
    <template v-if="loading">
      <div class="loading-state">
        <n-spin />
      </div>
    </template>

    <template v-else-if="article">
      <workbench-header
        v-bind="headerProps"
        :collapsed="headerCollapsed"
        v-model:title="form.title"
        @complete="complete"
        @save-draft="saveDraft"
        @archive="archive"
        @restore="restore"
        @toggle-collapsed="headerCollapsed = !headerCollapsed"
      />

      <div class="workbench-shell">
        <section class="writing-area">
          <article-settings-panel
            v-model:tags="form.tags"
            :cover-images="coverImages"
            :archived="isArchived"
            @upload-cover="handleCoverUpload"
            @open-cover-library="coverLibraryOpen = true"
            @reorder-covers="reorderCovers"
            @remove-cover="removeCover"
          />

          <markdown-workspace
            v-model="form.body"
            :disabled="isArchived"
            :review-markdown="reviewOpen ? reviewMarkdown : null"
            :collapsed="previewCollapsed"
            @toggle-preview="previewCollapsed = !previewCollapsed"
            @upload-images="uploadMarkdownImages"
          >
            <template v-if="reviewOpen" #editor>
              <rewrite-review-pane
                :blocks="assistant.pendingProposal?.diffBlocks ?? []"
                :decisions="reviewDecisions"
                :applying="applyingProposal"
                @decide="decideBlock"
                @decide-all="decideAllBlocks"
                @confirm="confirmRewrite"
                @reject-proposal="rejectCurrentProposal"
                @close="reviewOpen = false"
              />
            </template>
          </markdown-workspace>
        </section>

        <ai-assistant-panel
          :class="{ 'is-expanded': !assistantCollapsed }"
          :messages="assistant.messages"
          :pending-proposal="assistant.pendingProposal"
          :referenced-materials="referencedMaterials"
          :styles="styles"
          :models="models"
          :selected-style-id="form.styleId"
          :selected-model-id="selectedModelId"
          :collapsed="assistantCollapsed"
          :archived="isArchived"
          :loading="assistantLoading"
          :pending-instruction="pendingInstruction"
          :failure-message="assistantFailure"
          @toggle-collapsed="assistantCollapsed = !assistantCollapsed"
          @add-materials="materialModalOpen = true"
          @remove-material="confirmMaterials(referencedMaterials.map((item) => item.materialId).filter((id) => id !== $event))"
          @update-style="form.styleId = $event"
          @update-model="selectedModelId = $event"
          @send="sendRewrite"
          @stop="stopRewrite"
          @review="openProposal"
        />
      </div>

      <material-citation-modal
        v-model:show="materialModalOpen"
        :referenced-ids="referencedMaterials.map((item) => item.materialId)"
        @confirm="confirmMaterials"
      />

      <cover-image-library-modal
        v-model:show="coverLibraryOpen"
        :selected-ids="coverImages.map((image) => image.id)"
        :saving="coverSaving"
        @confirm="saveCoverSelection"
      />
    </template>
  </main>
</template>

<style scoped>
.workbench-page {
  height: 100dvh;
  min-height: 0;
  max-width: 1680px;
  margin: 0 auto;
  padding: var(--vs-content-padding);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--vs-bg);
}

.loading-state {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.workbench-shell {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 380px;
  gap: 12px;
}

.workbench-page.assistant-collapsed .workbench-shell {
  grid-template-columns: minmax(0, 1fr) 52px;
}

.writing-area {
  min-width: 0;
  min-height: 0;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 12px;
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  padding: 12px;
  overflow: hidden;
  background: var(--vs-glass-78);
  box-shadow: var(--vs-shadow-md);
}

@media (max-width: 1200px) {
  .workbench-shell {
    grid-template-columns: minmax(0, 1fr) 52px;
    position: relative;
  }

  .workbench-page:not(.assistant-collapsed) :deep(.ai-assistant-panel.is-expanded) {
    position: absolute;
    z-index: 20;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(380px, 92vw);
    box-shadow: var(--vs-shadow-lg);
  }
}

@media (max-width: 900px) {
  .workbench-page {
    padding: 8px;
  }

  .workbench-shell {
    gap: 8px;
  }

  .writing-area {
    padding: 8px;
  }
}
</style>
