<script setup lang="ts">
import { computed } from 'vue'
import { NButton, NEmpty, NTag } from 'naive-ui'
import type { RewriteDiffBlock } from '@vibe-scribe/shared'
import type { ReviewDecisionMap } from '@/utils/rewriteReview'

const props = withDefaults(
  defineProps<{
    blocks: RewriteDiffBlock[]
    decisions: ReviewDecisionMap
    applying?: boolean
  }>(),
  { applying: false },
)

const emit = defineEmits<{
  decide: [id: string, decision: 'accepted' | 'rejected']
  decideAll: [decision: 'accepted' | 'rejected']
  confirm: []
  rejectProposal: []
  close: []
}>()

const changed = computed(() => props.blocks.filter((block) => block.changeType !== 'unchanged'))
const unresolved = computed(() =>
  changed.value.filter((block) => props.decisions[block.id] === 'pending').length,
)

function changeLabel(changeType: RewriteDiffBlock['changeType']) {
  return {
    added: '新增',
    deleted: '删除',
    modified: '修改',
    unchanged: '未变',
  }[changeType]
}

function decisionLabel(blockId: string) {
  return {
    accepted: '已接受',
    rejected: '已拒绝',
    pending: '待决定',
  }[props.decisions[blockId] ?? 'pending']
}
</script>

<template>
  <section class="rewrite-review-pane" data-testid="rewrite-review">
    <header class="review-header">
      <div class="review-title">
        <strong>审阅 AI 修改</strong>
        <span>{{ changed.length }} 个变化，{{ unresolved }} 个待决定</span>
      </div>
      <div class="review-actions">
        <n-button class="accept-all" size="small" @click="emit('decideAll', 'accepted')">全部接受</n-button>
        <n-button class="reject-all" size="small" @click="emit('decideAll', 'rejected')">全部拒绝</n-button>
      </div>
    </header>

    <n-empty v-if="!changed.length" description="AI 未修改正文" />

    <div v-else class="review-blocks">
      <article
        v-for="block in changed"
        :key="block.id"
        :class="['rewrite-block', `change-${block.changeType}`, `decision-${decisions[block.id] ?? 'pending'}`]"
      >
        <div class="block-head">
          <n-tag size="small" :bordered="false">{{ changeLabel(block.changeType) }}</n-tag>
          <span class="decision-label">{{ decisionLabel(block.id) }}</span>
        </div>
        <div class="diff-columns">
          <div class="diff-side before-side">
            <span class="diff-label">原文</span>
            <pre class="rewrite-before">{{ block.originalMarkdown || '（无）' }}</pre>
          </div>
          <div class="diff-side after-side">
            <span class="diff-label">AI 建议</span>
            <pre class="rewrite-after">{{ block.proposedMarkdown || '（删除）' }}</pre>
          </div>
        </div>
        <div class="block-actions">
          <n-button size="small" @click="emit('decide', block.id, 'accepted')">接受</n-button>
          <n-button size="small" @click="emit('decide', block.id, 'rejected')">拒绝</n-button>
        </div>
      </article>
    </div>

    <footer class="review-footer">
      <n-button @click="emit('rejectProposal')">拒绝整份提案</n-button>
      <n-button @click="emit('close')">稍后处理</n-button>
      <n-button
        class="confirm-apply"
        type="primary"
        :loading="applying"
        :disabled="unresolved > 0"
        @click="emit('confirm')"
      >
        确认应用
      </n-button>
    </footer>
  </section>
</template>

<style scoped>
.rewrite-review-pane {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  background: #fffefa;
  box-shadow: var(--vs-shadow-sm);
}

.review-header,
.review-footer,
.block-head,
.block-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.review-header {
  justify-content: space-between;
}

.review-title {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.review-title strong {
  font-size: 15px;
  color: var(--vs-text);
}

.review-title span,
.decision-label,
.diff-label {
  font-size: 12px;
  color: var(--vs-text-secondary);
}

.review-actions,
.review-footer {
  flex-wrap: wrap;
}

.review-blocks {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 48vh;
  overflow: auto;
  padding-right: 4px;
}

.rewrite-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--vs-border-card);
  border-left: 4px solid var(--vs-border);
  border-radius: var(--vs-radius);
  background: #fff;
}

.rewrite-block.change-added {
  border-left-color: #5c9f74;
}

.rewrite-block.change-deleted {
  border-left-color: #d37568;
}

.rewrite-block.change-modified {
  border-left-color: var(--vs-primary);
}

.rewrite-block.decision-accepted {
  background: #f6fbf4;
}

.rewrite-block.decision-rejected {
  opacity: 0.72;
}

.block-head {
  justify-content: space-between;
}

.diff-columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.diff-side {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

pre {
  min-height: 64px;
  margin: 0;
  padding: 10px;
  border-radius: var(--vs-radius);
  white-space: pre-wrap;
  overflow: auto;
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace;
  font-size: 12px;
  line-height: 1.55;
}

.rewrite-before {
  background: #fff6f4;
  border: 1px solid #f1d7d2;
}

.rewrite-after {
  background: #f5fbf5;
  border: 1px solid #d6ead6;
}

.review-footer {
  justify-content: flex-end;
  padding-top: 10px;
  border-top: 1px solid var(--vs-border);
}

@media (max-width: 760px) {
  .review-header {
    align-items: flex-start;
    flex-direction: column;
  }

  .diff-columns {
    grid-template-columns: 1fr;
  }
}
</style>
