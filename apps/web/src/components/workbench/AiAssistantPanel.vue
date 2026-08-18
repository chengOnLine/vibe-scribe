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
    pendingInstruction?: string | null
    failureMessage?: Pick<ArticleAiMessage, 'content' | 'errorMessage'> | null
  }>(),
  { pendingProposal: null, loading: false, pendingInstruction: null, failureMessage: null },
)

const emit = defineEmits<{
  toggleCollapsed: []
  addMaterials: []
  removeMaterial: [id: string]
  updateStyle: [id: string | null]
  updateModel: [id: string | null]
  send: [instruction: string]
  stop: []
  review: [proposalId: string]
}>()

const instruction = ref('')
const messagesRef = ref<HTMLElement | null>(null)
const scrollTopBeforeCollapse = ref(0)
const contextExpanded = ref(true)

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

const selectedStyleLabel = computed(
  () => props.styles.find((style) => style.id === props.selectedStyleId)?.name ?? '未选择风格',
)
const selectedModelLabel = computed(
  () => modelOptions.value.find((model) => model.value === selectedModelValue.value)?.label ?? '自动模型',
)
const contextSummary = computed(
  () => `${props.referencedMaterials.length} 个素材 · ${selectedStyleLabel.value} · ${selectedModelLabel.value}`,
)

function updateStyle(value: string | null) {
  emit('updateStyle', value)
}

function updateModel(value: string) {
  emit('updateModel', value === '__auto__' ? null : value)
}

function toggleContext() {
  contextExpanded.value = !contextExpanded.value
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

watch(
  [
    () => props.messages.length,
    () => props.loading,
    () => props.pendingInstruction,
    () => props.failureMessage,
  ],
  async () => {
    await nextTick()
    if (messagesRef.value) messagesRef.value.scrollTop = messagesRef.value.scrollHeight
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
      <button
        class="assistant-rail"
        type="button"
        aria-label="展开 AI 助手"
        title="展开 AI 助手"
        @click="emit('toggleCollapsed')"
      >
        <span class="ai-mark">AI</span>
        <span v-if="pendingProposal" class="pending-dot" title="有待审阅提案" />
        <span class="chevron-icon" aria-hidden="true">«</span>
      </button>
    </template>

    <template v-else>
      <header class="assistant-header">
        <div>
          <h2><span class="ai-icon" aria-hidden="true">✦</span>AI 创作助手</h2>
        </div>
        <n-button
          class="icon-button"
          size="small"
          quaternary
          aria-label="收起 AI 助手"
          title="收起 AI 助手"
          @click="emit('toggleCollapsed')"
        >
          <span class="chevron-icon" aria-hidden="true">»</span>
        </n-button>
      </header>

      <section class="context-card">
        <div class="section-head">
          <div class="context-heading">
            <strong>创作上下文</strong>
            <span class="context-summary">{{ contextSummary }}</span>
          </div>
          <div class="context-actions">
            <button
              class="context-toggle"
              type="button"
              :aria-expanded="contextExpanded"
              :aria-label="contextExpanded ? '收起创作上下文' : '展开创作上下文'"
              :title="contextExpanded ? '收起创作上下文' : '展开创作上下文'"
              @click="toggleContext"
            >
              <span class="chevron-icon" aria-hidden="true">{{ contextExpanded ? '«' : '»' }}</span>
            </button>
            <n-button
              v-if="contextExpanded"
              class="add-material-button"
              size="tiny"
              aria-label="添加素材"
              title="添加素材"
              :disabled="!canMutateContext"
              @click="emit('addMaterials')"
            >
              <span aria-hidden="true">+</span>
            </n-button>
          </div>
        </div>
        <div v-if="contextExpanded" class="context-details">
          <div v-if="referencedMaterials.length" class="material-chips">
            <span
              v-for="material in referencedMaterials"
              :key="material.materialId"
              class="material-chip material-chip--truncate"
            >
              <span class="chip-title" :title="material.title">
                <span aria-hidden="true">▣</span>
                {{ material.title }}
              </span>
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
          <section class="selector-grid">
            <label>
              <span><span aria-hidden="true">文</span> 风格</span>
              <n-select
                class="selector-control"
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
              <span><span aria-hidden="true">◎</span> 模型</span>
              <n-select
                class="selector-control"
                :value="selectedModelValue"
                :options="modelOptions"
                size="small"
                placeholder="自动（改写/通用）"
                :disabled="archived"
                @update:value="updateModel"
              />
            </label>
          </section>
        </div>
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
        <article
          v-if="pendingInstruction && loading"
          class="message-item user pending-user-message"
        >
          <p>{{ pendingInstruction }}</p>
        </article>
        <article
          v-if="pendingInstruction && loading"
          class="message-item assistant waiting-message"
          aria-live="polite"
        >
          <div class="message-meta waiting-meta">
            <span class="ai-icon" aria-hidden="true">✦</span>
            <span class="waiting-dots" aria-label="AI 正在生成"><i /><i /><i /></span>
            <span>AI 正在分析素材…</span>
          </div>
          <p>正在生成可审阅的改写提案</p>
        </article>
        <article v-if="failureMessage" class="message-item assistant failed">
          <div class="message-meta failure-meta">
            <span class="failure-icon" aria-hidden="true">!</span>
            <strong>生成失败</strong>
          </div>
          <p>{{ failureMessage.content }}</p>
          <p v-if="failureMessage.errorMessage" class="message-error">
            {{ failureMessage.errorMessage }}
          </p>
        </article>
        <n-empty
          v-if="!messages.length && !pendingInstruction && !failureMessage"
          description="还没有对话，告诉 AI 你想怎样修改文章。"
          size="small"
        />
      </section>

      <section class="instruction-box">
        <p v-if="hasPendingProposal" class="pending-hint">请先应用或拒绝当前提案</p>
        <textarea
          v-model="instruction"
          placeholder="告诉 AI 你想怎样修改文章"
          rows="4"
          :disabled="archived || loading"
          @keydown.ctrl.enter.prevent="sendInstruction"
          @keydown.meta.enter.prevent="sendInstruction"
        />
        <div class="instruction-actions">
          <span class="send-hint">Ctrl/⌘ + Enter 发送</span>
          <n-button
            v-if="loading"
            class="stop-button"
            type="warning"
            title="停止生成"
            @click="emit('stop')"
          >
            <span class="stop-icon" aria-hidden="true" />
            停止
          </n-button>
          <n-button
            v-else
            class="send-button"
            type="primary"
            :disabled="sendDisabled"
            title="发送改写请求"
            @click="sendInstruction"
          >
            <span aria-hidden="true">➤</span>
            发送
          </n-button>
        </div>
      </section>
    </template>
  </aside>
</template>

<style scoped>
.ai-assistant-panel {
  width: 380px;
  min-width: 340px;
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

.icon-button {
  min-width: 32px;
  padding: 0 6px;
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
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 17px;
  font-weight: 800;
}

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
  min-width: 0;
  flex-shrink: 0;
  padding: 12px;
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius);
  background: rgba(255, 255, 255, 0.72);
}

.section-head,
.instruction-actions,
.message-meta {
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.context-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.section-head strong {
  font-size: 13px;
}

.context-toggle {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid var(--vs-border);
  border-radius: 8px;
  background: #fff;
  color: var(--vs-text);
  cursor: pointer;
}

.context-heading {
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 7px;
}

.context-heading strong {
  flex: 0 0 auto;
  white-space: nowrap;
}

.context-heading .context-summary {
  max-width: 150px;
  overflow: hidden;
  color: var(--vs-text-secondary);
  font-size: 11px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.context-details {
  min-width: 0;
  display: grid;
  gap: 10px;
  margin-top: 10px;
}

.ai-icon,
.failure-icon,
.chevron-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ai-icon {
  width: 20px;
  height: 20px;
  border-radius: 7px;
  background: var(--vs-primary-soft);
  color: var(--vs-primary);
  font-size: 12px;
}

.chevron-icon {
  width: 18px;
  height: 18px;
  color: var(--vs-text-secondary);
  font-size: 14px;
}

.failure-icon {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #d97865;
  color: #fff;
  font-size: 12px;
  font-weight: 800;
}

.material-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.material-chip {
  max-width: 100%;
  min-width: 0;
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
  min-width: 0;
  max-width: 100%;
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.material-chip--truncate {
  width: min(100%, 280px);
}

.material-chip button {
  flex: 0 0 auto;
  border: none;
  background: transparent;
  color: var(--vs-text-muted);
  cursor: pointer;
}

.selector-grid {
  min-width: 0;
  flex-shrink: 0;
  display: grid;
  gap: 10px;
}

.selector-grid label {
  min-width: 0;
  display: grid;
  gap: 6px;
}

.selector-grid label > span {
  font-size: 12px;
  font-weight: 700;
  color: var(--vs-text-secondary);
}

.selector-grid :deep(.n-select),
.selector-grid :deep(.n-base-selection) {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.selector-control {
  display: block;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.add-material-button {
  min-width: 28px;
  padding: 0 7px;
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

.waiting-meta,
.failure-meta {
  justify-content: flex-start;
  color: var(--vs-text-secondary);
  font-size: 12px;
}

.waiting-dots {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.waiting-dots i {
  width: 5px;
  height: 5px;
  display: block;
  border-radius: 50%;
  background: var(--vs-primary);
  animation: assistant-waiting-dot 1.1s ease-in-out infinite;
}

.waiting-dots i:nth-child(2) {
  animation-delay: 0.16s;
}

.waiting-dots i:nth-child(3) {
  animation-delay: 0.32s;
}

.failure-meta {
  color: #b45e45;
}

.stop-button {
  color: #a55d4e;
}

.stop-icon {
  width: 13px;
  height: 13px;
  display: inline-block;
  border-radius: 3px;
  background: currentColor;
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

button:focus-visible,
textarea:focus-visible {
  outline: 2px solid var(--vs-primary);
  outline-offset: 2px;
}

.instruction-actions {
  margin-top: 8px;
}

@keyframes assistant-waiting-dot {
  0%,
  60%,
  100% {
    opacity: 0.35;
    transform: translateY(0);
  }

  30% {
    opacity: 1;
    transform: translateY(-3px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .waiting-dots i {
    animation: none;
    opacity: 0.7;
  }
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
