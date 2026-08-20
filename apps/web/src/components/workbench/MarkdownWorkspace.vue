<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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
const panesEl = ref<HTMLElement | null>(null)
let editorScroller: HTMLElement | null = null
let syncing = false
let bindAttempts = 0
let syncFrame: number | null = null

/** 编辑区占宽比例（0.15~0.85），拖动分隔条时更新 */
const editorRatio = ref(0.5)
const MIN_EDITOR_RATIO = 0.15
const MAX_EDITOR_RATIO = 0.85
let resizing = false

/** 两栏 grid 宽度：通过 CSS 变量控制编辑区比例，预览区自动占余量 */
const panesStyle = computed(() => ({
  '--vs-editor-width': `${editorRatio.value * 100}%`,
} as Record<string, string>))

function onDividerMouseDown(event: MouseEvent) {
  if (props.collapsed) return
  resizing = true
  document.body.style.cursor = 'col-resize'
  document.body.style.userSelect = 'none'
  window.addEventListener('mousemove', onDividerMouseMove)
  window.addEventListener('mouseup', onDividerMouseUp)
  event.preventDefault()
}

function onDividerMouseMove(event: MouseEvent) {
  if (!resizing || !panesEl.value) return
  const rect = panesEl.value.getBoundingClientRect()
  if (rect.width <= 0) return
  const ratio = (event.clientX - rect.left) / rect.width
  editorRatio.value = Math.min(
    MAX_EDITOR_RATIO,
    Math.max(MIN_EDITOR_RATIO, ratio),
  )
}

function onDividerMouseUp() {
  if (!resizing) return
  resizing = false
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
  window.removeEventListener('mousemove', onDividerMouseMove)
  window.removeEventListener('mouseup', onDividerMouseUp)
}

function syncScroll(source: HTMLElement, target: HTMLElement) {
  if (syncing) return
  const sourceRange = Math.max(0, source.scrollHeight - source.clientHeight)
  const targetRange = Math.max(0, target.scrollHeight - target.clientHeight)
  const progress = sourceRange > 0 ? source.scrollTop / sourceRange : 0

  syncing = true
  target.scrollTop = targetRange > 0 ? progress * targetRange : 0

  if (syncFrame !== null) cancelAnimationFrame(syncFrame)
  syncFrame = requestAnimationFrame(() => {
    syncFrame = requestAnimationFrame(() => {
      syncing = false
      syncFrame = null
    })
  })
}

function bindEditorScroller() {
  const nextScroller = editorPane.value?.querySelector<HTMLElement>('.cm-scroller') ?? null
  if (nextScroller && nextScroller !== editorScroller) {
    editorScroller?.removeEventListener('scroll', onEditorScroll)
    editorScroller = nextScroller
    editorScroller.addEventListener('scroll', onEditorScroll, { passive: true })
    return
  }
  if (editorScroller) return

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

watch(
  () => props.modelValue,
  async () => {
    await nextTick()
    if (!editorScroller) bindEditorScroller()
  },
)

onBeforeUnmount(() => {
  if (syncFrame !== null) cancelAnimationFrame(syncFrame)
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

    <div ref="panesEl" class="markdown-panes" :style="panesStyle">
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
        class="pane-divider"
        role="separator"
        aria-orientation="vertical"
        aria-label="调整编辑区与预览区宽度"
        title="拖动调整编辑区与预览区宽度"
        @mousedown="onDividerMouseDown"
      >
        <span class="pane-divider-grip" aria-hidden="true"></span>
      </div>

      <div
        ref="previewPane"
        class="markdown-preview-pane"
        :class="{ 'mobile-hidden': mobileTab !== 'preview' }"
      >
        <header class="preview-toolbar">
          <select v-model="previewTheme" aria-label="预览主题">
            <option value="default">默认</option>
            <option value="github">GitHub</option>
            <option value="smart-blue">蓝色</option>
          </select>
          <button
            class="preview-toggle"
            type="button"
            :aria-label="collapsed ? '展开实时预览' : '收起实时预览'"
            :title="collapsed ? '展开实时预览' : '收起实时预览'"
            @click="emit('togglePreview')"
          >
            <span class="chevron-icon" aria-hidden="true">{{ collapsed ? '«' : '»' }}</span>
          </button>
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
  grid-template-columns: minmax(0, var(--vs-editor-width, 50%)) 12px minmax(0, calc(100% - var(--vs-editor-width, 50%) - 12px));
  overflow: hidden;
  background: transparent;
}

.pane-divider {
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: col-resize;
  touch-action: none;
  user-select: none;
}

.pane-divider-grip {
  width: 3px;
  height: 44px;
  border-radius: 2px;
  background: var(--workspace-border);
  transition: background 0.15s ease;
}

.pane-divider:hover .pane-divider-grip {
  background: #4d7c6f;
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

.preview-toggle {
  min-width: 32px;
  padding: 0 7px;
}

.chevron-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  font-size: 18px;
  line-height: 1;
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

.preview-collapsed .pane-divider {
  display: none;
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
  overflow: auto !important;
  scrollbar-gutter: auto !important;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

:deep(.cm-scroller::-webkit-scrollbar) {
  display: none;
  width: 0;
  height: 0;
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
  padding: 4px 18px 18px;
}

:deep(.md-editor-preview) {
  box-sizing: border-box;
  max-width: 860px;
  margin: 0 auto;
  padding: 16px 34px 24px;
  border: 1px solid #e7ded0;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 16px 36px rgba(68, 55, 35, 0.08);
}

:deep(.md-editor-preview > :first-child) {
  margin-top: 0;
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

  .pane-divider {
    display: none;
  }

  :deep(.md-editor-preview-wrapper) {
    padding: 6px 12px 12px;
  }

  :deep(.md-editor-preview) {
    padding: 14px 22px 20px;
  }

  .mobile-hidden {
    display: none;
  }

  .markdown-editor-pane {
    border-right: 0;
  }
}
</style>
