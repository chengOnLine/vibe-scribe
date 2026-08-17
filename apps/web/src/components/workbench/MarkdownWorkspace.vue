<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { MdEditor, MdPreview } from 'md-editor-v3'

const props = defineProps<{
  modelValue: string
  disabled?: boolean
  reviewMarkdown?: string | null
  collapsed?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  uploadImages: [files: File[], done: (urls: string[]) => void]
  togglePreview: []
}>()

const previewTheme = ref<'default' | 'github' | 'smart-blue'>('default')
const mobileTab = ref<'edit' | 'preview'>('edit')
const previewMarkdown = computed(() => props.reviewMarkdown ?? props.modelValue)
const editorPane = ref<HTMLElement | null>(null)
const previewPane = ref<HTMLElement | null>(null)
let editorScroller: HTMLElement | null = null
let syncing = false
let bindAttempts = 0

function syncScroll(source: HTMLElement, target: HTMLElement) {
  if (syncing) return
  const sourceRange = source.scrollHeight - source.clientHeight
  const targetRange = target.scrollHeight - target.clientHeight
  if (sourceRange <= 0 || targetRange <= 0) return
  syncing = true
  target.scrollTop = (source.scrollTop / sourceRange) * targetRange
  requestAnimationFrame(() => {
    syncing = false
  })
}

function bindEditorScroller() {
  editorScroller = editorPane.value?.querySelector<HTMLElement>('.cm-scroller') ?? null
  if (editorScroller) {
    editorScroller.addEventListener('scroll', onEditorScroll, { passive: true })
    return
  }
  bindAttempts += 1
  if (bindAttempts < 20) requestAnimationFrame(bindEditorScroller)
}

function onEditorScroll() {
  if (editorScroller && previewPane.value) syncScroll(editorScroller, previewPane.value)
}

function onPreviewScroll() {
  if (editorScroller && previewPane.value) syncScroll(previewPane.value, editorScroller)
}

onMounted(async () => {
  await nextTick()
  bindEditorScroller()
  previewPane.value?.addEventListener('scroll', onPreviewScroll, { passive: true })
})

onBeforeUnmount(() => {
  editorScroller?.removeEventListener('scroll', onEditorScroll)
  previewPane.value?.removeEventListener('scroll', onPreviewScroll)
})
</script>

<template>
  <section
    class="markdown-workspace"
    :class="{ 'preview-collapsed': collapsed }"
    data-testid="markdown-workspace"
  >
    <div class="mobile-tabs" role="tablist">
      <button
        type="button"
        :class="{ active: mobileTab === 'edit' }"
        @click="mobileTab = 'edit'"
      >
        编辑
      </button>
      <button
        type="button"
        :class="{ active: mobileTab === 'preview' }"
        @click="mobileTab = 'preview'"
      >
        预览
      </button>
    </div>

    <div class="markdown-panes">
      <div
        ref="editorPane"
        class="markdown-editor-pane"
        :class="{ 'mobile-hidden': mobileTab !== 'edit' }"
      >
        <slot name="editor">
          <md-editor
            :model-value="modelValue"
            :preview="false"
            :disabled="disabled"
            language="zh-CN"
            @update:model-value="emit('update:modelValue', $event)"
            @on-upload-img="(files, callback) => emit('uploadImages', files, callback)"
          />
        </slot>
      </div>

      <div
        ref="previewPane"
        class="markdown-preview-pane"
        :class="{ 'mobile-hidden': mobileTab !== 'preview' }"
      >
        <header class="preview-toolbar">
          <button
            type="button"
            :aria-label="collapsed ? '展开实时预览' : '收起实时预览'"
            @click="emit('togglePreview')"
          >
            {{ collapsed ? '展开' : '收起' }}
          </button>
          <select v-model="previewTheme" aria-label="预览主题">
            <option value="default">默认</option>
            <option value="github">GitHub</option>
            <option value="smart-blue">蓝色</option>
          </select>
        </header>

        <md-preview
          id="workbench-preview"
          :model-value="previewMarkdown"
          :preview-theme="previewTheme"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.markdown-workspace,
.markdown-panes,
.markdown-editor-pane,
.markdown-preview-pane {
  min-height: 0;
  height: 100%;
}

.markdown-workspace {
  --workspace-border: var(--vs-border, #e5e7eb);
  --workspace-surface: #fff;
  --workspace-muted: #f7f8f6;
  --workspace-text: #1f2933;
  --workspace-subtle: #697386;
}

.markdown-panes {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  overflow: hidden;
  background: transparent;
}

.markdown-editor-pane {
  overflow: hidden;
  border: 1px solid var(--workspace-border);
  border-radius: 10px;
  background: var(--workspace-surface);
}

.markdown-preview-pane {
  overflow: auto;
  border: 1px solid var(--workspace-border);
  border-radius: 10px;
  background: #f6f3ec;
  scrollbar-width: thin;
  scrollbar-color: #c8c0b2 transparent;
}

.preview-toolbar {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  height: 44px;
  padding: 0 14px;
  background: rgba(246, 243, 236, 0.92);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--workspace-border);
}

.preview-toolbar button,
.preview-toolbar select,
.mobile-tabs button {
  min-height: 32px;
  border: 1px solid var(--workspace-border);
  border-radius: 6px;
  background: #fff;
  color: var(--workspace-text);
  font: inherit;
}

.preview-toolbar button,
.mobile-tabs button {
  padding: 0 12px;
  cursor: pointer;
}

.preview-toolbar select {
  padding: 0 28px 0 10px;
}

.preview-collapsed .markdown-panes {
  grid-template-columns: minmax(0, 1fr) 48px;
  gap: 8px;
}

.preview-collapsed .markdown-preview-pane :deep(.md-editor-preview) {
  display: none;
}

.preview-collapsed .preview-toolbar {
  height: 100%;
  align-items: flex-start;
  padding: 8px 6px;
}

.preview-collapsed .preview-toolbar select {
  display: none;
}

.preview-collapsed .preview-toolbar button {
  writing-mode: vertical-rl;
  padding: 8px 0;
}

.mobile-tabs {
  display: none;
}

:deep(.md-editor) {
  height: 100%;
  border: 0;
  border-radius: 0;
}

:deep(.md-editor-toolbar-wrapper) {
  min-height: 44px;
  height: 44px;
  border-bottom-color: var(--workspace-border);
}

:deep(.cm-scroller) {
  scrollbar-width: thin;
  scrollbar-color: #c8c0b2 transparent;
}

:deep(.cm-scroller::-webkit-scrollbar) {
  width: 3px;
  height: 3px;
}

.markdown-preview-pane::-webkit-scrollbar {
  width: 3px;
  height: 3px;
}

:deep(.cm-scroller::-webkit-scrollbar-track),
.markdown-preview-pane::-webkit-scrollbar-track {
  background: transparent;
}

:deep(.cm-scroller::-webkit-scrollbar-thumb),
.markdown-preview-pane::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: #c8c0b2;
}

:deep(.md-editor-preview-wrapper) {
  padding: 32px;
}

:deep(.md-editor-preview) {
  box-sizing: border-box;
  max-width: 780px;
  min-height: calc(100% - 64px);
  margin: 0 auto;
  padding: 42px 52px;
  border: 1px solid #e7ded0;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 16px 36px rgba(68, 55, 35, 0.08);
}

@media (max-width: 900px) {
  .mobile-tabs {
    display: flex;
    gap: 6px;
    padding: 8px 0;
  }

  .mobile-tabs button.active {
    border-color: #4d7c6f;
    color: #275c50;
    background: #eef6f2;
  }

  .markdown-panes {
    grid-template-columns: minmax(0, 1fr);
  }

  :deep(.md-editor-preview-wrapper) {
    padding: 16px;
  }

  :deep(.md-editor-preview) {
    padding: 24px 22px;
  }

  .mobile-hidden {
    display: none;
  }

  .markdown-editor-pane {
    border-right: 0;
  }
}
</style>
