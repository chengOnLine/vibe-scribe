<script setup lang="ts">
import { computed } from 'vue'
import { NButton, NDropdown } from 'naive-ui'
import StatusBadge from '@/components/common/StatusBadge.vue'
import type { ArticleStatus } from '@vibe-scribe/shared'
import type { AutosaveStatus } from '@/composables/useWorkbenchAutosave'

const props = defineProps<{
  title: string
  status: ArticleStatus
  characterCount: number
  referenceCount: number
  saveStatus: AutosaveStatus
  archived: boolean
}>()

const emit = defineEmits<{
  'update:title': [value: string]
  complete: []
  saveDraft: []
  archive: []
  restore: []
}>()

const saveLabel = computed(() => {
  if (props.archived) return '归档中，自动保存暂停'
  return {
    idle: '等待编辑',
    saving: '保存中…',
    saved: '已自动保存',
    error: '保存失败',
  }[props.saveStatus]
})

const moreOptions = computed(() =>
  props.archived
    ? [{ label: '恢复文章', key: 'restore' }]
    : [
        { label: '保存为草稿', key: 'saveDraft' },
        { label: '归档文章', key: 'archive' },
      ],
)

function selectAction(key: string) {
  if (key === 'saveDraft') emit('saveDraft')
  if (key === 'archive') emit('archive')
  if (key === 'restore') emit('restore')
}
</script>

<template>
  <header class="workbench-header">
    <div class="title-zone">
      <input
        :value="title"
        aria-label="文章标题"
        class="title-input"
        placeholder="给这篇文章起个标题"
        :disabled="archived"
        @input="emit('update:title', ($event.target as HTMLInputElement).value)"
      />
      <div class="header-meta">
        <status-badge :status="status" />
        <span>{{ characterCount }} 字符</span>
        <span>引用素材 {{ referenceCount }} 条</span>
        <span :class="['save-status', saveStatus]">{{ saveLabel }}</span>
      </div>
    </div>

    <div class="header-actions">
      <n-button v-if="!archived" type="primary" @click="emit('complete')">标记已完成</n-button>
      <n-button v-else type="primary" @click="emit('restore')">恢复</n-button>
      <n-dropdown :options="moreOptions" trigger="click" @select="selectAction">
        <n-button>更多</n-button>
      </n-dropdown>
    </div>
  </header>
</template>

<style scoped>
.workbench-header {
  flex-shrink: 0;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 12px;
  padding: 14px 16px;
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  background: var(--vs-glass-84);
  backdrop-filter: var(--vs-glass-blur);
  box-shadow: var(--vs-shadow-sm);
}

.title-zone {
  min-width: 0;
  flex: 1;
}

.title-input {
  width: 100%;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--vs-text);
  font-size: clamp(24px, 3vw, 34px);
  font-weight: 800;
  line-height: 1.12;
}

.title-input::placeholder {
  color: var(--vs-text-muted);
}

.title-input:disabled {
  color: var(--vs-text-secondary);
}

.header-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 8px;
  font-size: 12px;
  color: var(--vs-text-secondary);
}

.save-status.saving {
  color: var(--vs-primary);
}

.save-status.error {
  color: #b45e45;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

@media (max-width: 720px) {
  .workbench-header {
    flex-direction: column;
  }

  .header-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
