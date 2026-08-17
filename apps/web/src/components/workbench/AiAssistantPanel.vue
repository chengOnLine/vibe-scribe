<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { NButton, NEmpty, NSelect, NTag } from 'naive-ui'
import type {
  ArticleAiMessage,
  ArticleMaterialView,
  ArticleRewriteProposal,
  ModelConfig,
  StyleProfile,
} from '@vibe-scribe/shared'

const props = withDefaults(
  defineProps<{
    messages: ArticleAiMessage[]
    pendingProposal?: ArticleRewriteProposal | null
    referencedMaterials: ArticleMaterialView[]
    styles: StyleProfile[]
    models: ModelConfig[]
    selectedStyleId: string | null
    selectedModelId: string | null
    collapsed: boolean
    archived: boolean
    loading?: boolean
  }>(),
  { pendingProposal: null, loading: false },
)

const emit = defineEmits<{
  toggleCollapsed: []
  addMaterials: []
  removeMaterial: [id: string]
  updateStyle: [id: string | null]
  updateModel: [id: string | null]
  send: [instruction: string]
  review: [proposalId: string]
}>()

const instruction = ref('')
const messagesRef = ref<HTMLElement | null>(null)
const scrollTopBeforeCollapse = ref(0)

const canMutateContext = computed(() => !props.archived)
const hasPendingProposal = computed(() => Boolean(props.pendingProposal))
const sendDisabled = computed(
  () => props.archived || props.loading || hasPendingProposal.value || !instruction.value.trim(),
)

const styleOptions = computed(() =>
  props.styles
    .filter((style) => style.status === 'active')
    .map((style) => ({
      label: style.name,
      value: style.id,
    })),
)

const selectedModelValue = computed(() => props.selectedModelId ?? '__auto__')
const modelOptions = computed(() => [
  { label: '自动（改写/通用）', value: '__auto__' },
  ...props.models
    .filter((model) => {
      const purposes = model.purposes ?? []
      return model.status === 'active' && (purposes.includes('rewrite') || purposes.includes('general'))
    })
    .map((model) => ({
      label: `${model.name} · ${model.modelId}`,
      value: model.id,
    })),
])

function updateStyle(value: string | null) {
  emit('updateStyle', value)
}

function updateModel(value: string) {
  emit('updateModel', value === '__auto__' ? null : value)
}

function sendInstruction() {
  const text = instruction.value.trim()
  if (sendDisabled.value || !text) return
  emit('send', text)
  instruction.value = ''
}

watch(
  () => props.collapsed,
  async (collapsed) => {
    if (collapsed) {
      scrollTopBeforeCollapse.value = messagesRef.value?.scrollTop ?? 0
      return
    }
    await nextTick()
    if (messagesRef.value) messagesRef.value.scrollTop = scrollTopBeforeCollapse.value
  },
)
</script>

<template>
  <aside
    :class="['ai-assistant-panel', { collapsed }]"
    data-testid="ai-assistant"
    aria-label="AI 创作助手"
  >
    <template v-if="collapsed">
      <button class="assistant-rail" type="button" @click="emit('toggleCollapsed')">
        <span class="ai-mark">AI</span>
        <span v-if="pendingProposal" class="pending-dot" title="有待审阅提案" />
        <span class="rail-text">展开</span>
      </button>
    </template>

    <template v-else>
      <header class="assistant-header">
        <div>
          <h2>AI 创作助手</h2>
          <p>结合素材、风格和模型，对 Markdown 正文提出可审阅修改。</p>
        </div>
        <n-button size="small" quaternary @click="emit('toggleCollapsed')">收起 AI 助手</n-button>
      </header>

      <section class="context-card">
        <div class="section-head">
          <strong>创作上下文</strong>
          <n-button size="tiny" :disabled="!canMutateContext" @click="emit('addMaterials')">添加素材</n-button>
        </div>
        <div v-if="referencedMaterials.length" class="material-chips">
          <span v-for="material in referencedMaterials" :key="material.materialId" class="material-chip">
            <span class="chip-title" :title="material.summary || material.title">{{ material.title }}</span>
            <button
              v-if="canMutateContext"
              type="button"
              title="移除引用"
              @click="emit('removeMaterial', material.materialId)"
            >
              &times;
            </button>
          </span>
        </div>
        <n-empty v-else description="还没有引用素材" size="small" />
      </section>

      <section class="selector-grid">
        <label>
          <span>风格</span>
          <n-select
            :value="selectedStyleId"
            :options="styleOptions"
            clearable
            size="small"
            placeholder="选择风格"
            :disabled="archived"
            @update:value="updateStyle"
          />
        </label>
        <label>
          <span>模型</span>
          <n-select
            :value="selectedModelValue"
            :options="modelOptions"
            size="small"
            placeholder="自动（改写/通用）"
            :disabled="archived"
            @update:value="updateModel"
          />
        </label>
      </section>

      <section ref="messagesRef" class="message-list" aria-label="AI 对话记录">
        <article
          v-for="message in messages"
          :key="message.id"
          :class="['message-item', message.role, { failed: message.status === 'failed' }]"
        >
          <div v-if="message.status === 'failed'" class="message-meta">
            <n-tag v-if="message.status === 'failed'" size="small" type="error">失败</n-tag>
          </div>
          <p>{{ message.content }}</p>
          <p v-if="message.errorMessage" class="message-error">{{ message.errorMessage }}</p>
          <n-button
            v-if="message.proposalId"
            size="tiny"
            type="primary"
            secondary
            @click="emit('review', message.proposalId)"
          >
            审阅差异
          </n-button>
        </article>
        <n-empty v-if="!messages.length" description="还没有对话，告诉 AI 你想怎样修改文章。" size="small" />
      </section>

      <section class="instruction-box">
        <p v-if="hasPendingProposal" class="pending-hint">请先应用或拒绝当前提案</p>
        <textarea
          v-model="instruction"
          placeholder="告诉 AI 你想怎样修改文章"
          rows="4"
          :disabled="archived"
          @keydown.ctrl.enter.prevent="sendInstruction"
          @keydown.meta.enter.prevent="sendInstruction"
        />
        <div class="instruction-actions">
          <span class="send-hint">Ctrl/⌘ + Enter 发送</span>
          <n-button
            class="send-button"
            type="primary"
            :loading="loading"
            :disabled="sendDisabled"
            @click="sendInstruction"
          >
            发送
          </n-button>
        </div>
      </section>
    </template>
  </aside>
</template>

<style scoped>
.ai-assistant-panel {
  width: 320px;
  min-width: 280px;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  background: linear-gradient(180deg, #fffefa 0%, #f6f8f1 100%);
  box-shadow: var(--vs-shadow-sm);
  color: var(--vs-text);
}

.ai-assistant-panel.collapsed {
  width: 52px;
  min-width: 52px;
  padding: 8px 6px;
}

.assistant-rail {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  border: 1px solid var(--vs-primary-soft-border);
  border-radius: var(--vs-radius);
  background: #fbfdf7;
  color: var(--vs-text);
  cursor: pointer;
}

.ai-mark {
  margin-top: 10px;
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--vs-primary-soft);
  color: var(--vs-primary);
  font-weight: 800;
}

.pending-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #d8843a;
  box-shadow: 0 0 0 4px rgba(216, 132, 58, 0.14);
}

.rail-text {
  writing-mode: vertical-rl;
  letter-spacing: 0.18em;
  font-size: 12px;
  color: var(--vs-text-secondary);
}

.assistant-header {
  flex-shrink: 0;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.assistant-header h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
}

.assistant-header p,
.send-hint,
.pending-hint,
.message-error {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--vs-text-secondary);
  line-height: 1.5;
}

.context-card,
.instruction-box {
  flex-shrink: 0;
  padding: 12px;
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius);
  background: rgba(255, 255, 255, 0.72);
}

.section-head,
.instruction-actions,
.message-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.section-head strong {
  font-size: 13px;
}

.material-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.material-chip {
  max-width: 100%;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: 1px solid var(--vs-primary-soft-border);
  border-radius: 999px;
  background: var(--vs-primary-soft);
  color: var(--vs-chip-text);
  font-size: 12px;
}

.chip-title {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.material-chip button {
  border: none;
  background: transparent;
  color: var(--vs-text-muted);
  cursor: pointer;
}

.selector-grid {
  flex-shrink: 0;
  display: grid;
  gap: 10px;
}

.selector-grid label {
  display: grid;
  gap: 6px;
}

.selector-grid label > span {
  font-size: 12px;
  font-weight: 700;
  color: var(--vs-text-secondary);
}

.message-list {
  flex: 1;
  min-height: 0;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
}

.message-item {
  padding: 12px;
  border: 1px solid var(--vs-border-card);
  border-radius: 14px;
  background: #fff;
}

.message-item.user {
  margin-right: 14px;
  border-color: #dbe8d6;
  background: #f6fbf2;
}

.message-item.assistant {
  margin-left: 14px;
  background: #fff;
}

.message-item.failed {
  margin-left: 0;
  border-color: #efc5be;
  background: #fff8f6;
}

.message-item p {
  margin: 0;
  white-space: pre-wrap;
  line-height: 1.55;
}

.message-item .n-button {
  margin-top: 8px;
}

.message-error,
.pending-hint {
  color: #b45e45;
}

textarea {
  width: 100%;
  resize: vertical;
  box-sizing: border-box;
  margin-top: 8px;
  padding: 10px;
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius);
  background: #fff;
  color: var(--vs-text);
  font: inherit;
  line-height: 1.6;
}

textarea:focus {
  outline: none;
  border-color: var(--vs-primary);
  box-shadow: 0 0 0 3px rgba(96, 129, 91, 0.12);
}

textarea:disabled {
  background: var(--vs-bg);
  color: var(--vs-text-muted);
}

.instruction-actions {
  margin-top: 8px;
}

@media (max-width: 980px) {
  .ai-assistant-panel {
    width: 100%;
    min-width: 0;
  }

  .ai-assistant-panel.collapsed {
    width: 100%;
    min-width: 0;
    height: 52px;
  }

  .assistant-rail {
    min-height: 0;
    flex-direction: row;
    justify-content: center;
  }

  .rail-text {
    writing-mode: horizontal-tb;
    letter-spacing: normal;
  }
}
</style>
