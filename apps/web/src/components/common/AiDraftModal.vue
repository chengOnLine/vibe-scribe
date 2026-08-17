<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMessage, NButton, NEmpty, NInput, NModal, NSelect, NSpin, NTag } from 'naive-ui'
import { ModelPurpose } from '@vibe-scribe/shared'
import type { ModelConfig, StyleProfile } from '@vibe-scribe/shared'
import { modelApi, styleApi } from '@/services/config.api'
import { workbenchApi } from '@/services/workbench.api'

const props = withDefaults(
  defineProps<{
    show: boolean
    recommendationId?: string
    hotspotIds?: string[]
    materialIds?: string[]
    sourceLabel?: string
  }>(),
  { sourceLabel: '已选创作素材' },
)

const emit = defineEmits<{
  'update:show': [value: boolean]
  created: [{ articleId: string }]
}>()

const message = useMessage()
const loading = ref(false)
const submitting = ref(false)
const loaded = ref(false)
const styles = ref<StyleProfile[]>([])
const models = ref<ModelConfig[]>([])
const styleId = ref<string | null>(null)
const modelId = ref<string | null>(null)
const instruction = ref('')

const activeStyles = computed(() => styles.value.filter((style) => style.status === 'active'))
const draftModels = computed(() =>
  models.value.filter((model) => {
    const purposes = model.purposes ?? []
    return (
      model.status === 'active' &&
      (purposes.includes(ModelPurpose.GenerateDraft) || purposes.includes(ModelPurpose.General))
    )
  }),
)
const styleOptions = computed(() =>
  activeStyles.value.map((style) => ({ label: style.name, value: style.id })),
)
const modelOptions = computed(() =>
  draftModels.value.map((model) => ({
    label: `${model.name} · ${model.modelId}`,
    value: model.id,
  })),
)
const canSubmit = computed(() => Boolean(styleId.value && modelId.value && !submitting.value))

async function loadConfigs() {
  if (loaded.value) return
  loading.value = true
  try {
    const [styleResponse, modelResponse] = await Promise.all([
      styleApi.list({ page: 1, pageSize: 100, status: 'active' }),
      modelApi.list({ page: 1, pageSize: 100, status: 'active' }),
    ])
    styles.value = (styleResponse.data as { items: StyleProfile[] }).items
    models.value = (modelResponse.data as { items: ModelConfig[] }).items
    styleId.value = activeStyles.value[0]?.id ?? null
    modelId.value = draftModels.value[0]?.id ?? null
    loaded.value = true
  } catch (error) {
    message.error((error as Error).message)
  } finally {
    loading.value = false
  }
}

function close() {
  if (!submitting.value) emit('update:show', false)
}

async function submit() {
  if (!canSubmit.value || !styleId.value || !modelId.value) return
  submitting.value = true
  try {
    const payload: Record<string, unknown> = {
      styleId: styleId.value,
      modelId: modelId.value,
    }
    if (props.recommendationId) payload.recommendationId = props.recommendationId
    if (props.hotspotIds?.length) payload.hotspotIds = props.hotspotIds
    if (props.materialIds?.length) payload.materialIds = props.materialIds
    if (instruction.value.trim()) payload.instruction = instruction.value.trim()

    const response = await workbenchApi.createAiDraft(payload as never)
    message.success(response.data.degraded ? '已生成初稿（当前为降级内容）' : 'AI 初稿已生成')
    emit('created', { articleId: response.data.articleId })
    emit('update:show', false)
  } catch (error) {
    message.error((error as Error).message)
  } finally {
    submitting.value = false
  }
}

watch(
  () => props.show,
  (show) => {
    if (show) void loadConfigs()
  },
)
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    title="AI 起稿"
    class="ai-draft-modal"
    :mask-closable="!submitting"
    @update:show="emit('update:show', $event)"
  >
    <div class="draft-intro">
      <div class="intro-mark">AI</div>
      <div>
        <p class="eyebrow">START WITH SIGNAL</p>
        <h2>先定调，再让 AI 落笔</h2>
        <p>本次选择只作用于这篇文章，不会改变内容策略的默认配置。</p>
      </div>
    </div>

    <div class="source-strip">
      <span class="source-kicker">创作来源</span>
      <strong>{{ sourceLabel }}</strong>
    </div>

    <n-spin :show="loading">
      <div class="selector-stack">
        <label class="selector-card">
          <span class="selector-number">01</span>
          <span class="selector-copy">
            <span class="selector-label">写作风格</span>
            <small>决定文章的语气、节奏与表达方式</small>
          </span>
          <n-select
            v-model:value="styleId"
            :options="styleOptions"
            placeholder="选择激活中的写作风格"
            :disabled="loading || submitting"
          />
        </label>

        <label class="selector-card">
          <span class="selector-number">02</span>
          <span class="selector-copy">
            <span class="selector-label">大模型</span>
            <small>仅展示激活且可用于 AI 起稿的模型</small>
          </span>
          <n-select
            v-model:value="modelId"
            :options="modelOptions"
            placeholder="选择可用模型"
            :disabled="loading || submitting"
          />
        </label>
      </div>

      <div v-if="!loading && (!activeStyles.length || !draftModels.length)" class="empty-config">
        <n-empty description="请先在配置中心激活写作风格和 AI 起稿模型" size="small" />
      </div>

      <div class="instruction-block">
        <div class="instruction-head">
          <span>补充要求</span>
          <n-tag size="small" :bordered="false">可选</n-tag>
        </div>
        <n-input
          v-model:value="instruction"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 4 }"
          placeholder="例如：面向刚入行的产品经理，先给结论，再用 3 个要点展开"
          :disabled="loading || submitting"
        />
      </div>
    </n-spin>

    <div class="modal-footer">
      <span class="footer-hint">生成后会直接打开文章草稿</span>
      <div class="footer-actions">
        <n-button :disabled="submitting" @click="close">取消</n-button>
        <n-button type="primary" :loading="submitting" :disabled="!canSubmit" @click="submit">
          AI 起稿
        </n-button>
      </div>
    </div>
  </n-modal>
</template>

<style scoped>
:global(.ai-draft-modal) {
  width: min(620px, calc(100vw - 32px));
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  box-shadow: 0 24px 70px rgba(39, 56, 42, 0.18);
}

.draft-intro {
  display: flex;
  gap: 14px;
  align-items: flex-start;
  padding: 2px 0 18px;
}

.intro-mark {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  border-radius: 13px;
  background: linear-gradient(145deg, var(--vs-primary), #91aa83);
  color: #fff;
  font: 800 12px ui-monospace, monospace;
  letter-spacing: 0.08em;
  box-shadow: 0 8px 20px rgba(75, 107, 75, 0.2);
}

.eyebrow {
  margin: 0 0 3px;
  color: var(--vs-primary);
  font: 700 10px ui-monospace, monospace;
  letter-spacing: 0.16em;
}

.draft-intro h2 {
  margin: 0;
  color: var(--vs-text);
  font-size: 20px;
  line-height: 1.35;
}

.draft-intro p:last-child {
  margin: 5px 0 0;
  color: var(--vs-text-secondary);
  font-size: 12px;
  line-height: 1.55;
}

.source-strip {
  display: flex;
  align-items: baseline;
  gap: 9px;
  margin-bottom: 14px;
  padding: 10px 12px;
  border-left: 3px solid var(--vs-primary);
  background: var(--vs-primary-soft);
  color: var(--vs-text);
  font-size: 13px;
}

.source-kicker {
  color: var(--vs-text-secondary);
  font-size: 11px;
}

.selector-stack {
  display: grid;
  gap: 10px;
}

.selector-card {
  display: grid;
  grid-template-columns: 34px minmax(130px, 1fr) minmax(210px, 1.2fr);
  gap: 10px;
  align-items: center;
  padding: 12px;
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius);
  background: #fffefa;
}

.selector-number {
  color: var(--vs-primary);
  font: 700 11px ui-monospace, monospace;
}

.selector-copy {
  display: grid;
  gap: 3px;
}

.selector-label {
  color: var(--vs-text);
  font-size: 13px;
  font-weight: 700;
}

.selector-copy small {
  color: var(--vs-text-secondary);
  font-size: 11px;
  line-height: 1.45;
}

.empty-config {
  margin-top: 12px;
  padding: 18px;
  border: 1px dashed var(--vs-border);
  border-radius: var(--vs-radius);
  background: #fcfbf6;
}

.instruction-block {
  margin-top: 14px;
}

.instruction-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 7px;
  color: var(--vs-text);
  font-size: 12px;
  font-weight: 700;
}

.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--vs-border-card);
}

.footer-hint {
  color: var(--vs-text-secondary);
  font-size: 11px;
}

.footer-actions {
  display: flex;
  gap: 8px;
}

@media (max-width: 620px) {
  .selector-card {
    grid-template-columns: 28px 1fr;
  }

  .selector-card :deep(.n-select) {
    grid-column: 2;
  }

  .modal-footer {
    align-items: flex-end;
    flex-direction: column;
  }
}
</style>
