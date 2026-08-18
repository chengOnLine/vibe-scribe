<script setup lang="ts">
import { computed, ref } from 'vue'
import { NButton, NImage, NUpload, type UploadFileInfo } from 'naive-ui'
import TagInput from '@/components/common/TagInput.vue'
import type { MediaFile } from '@vibe-scribe/shared'

const props = defineProps<{
  tags: string[]
  coverImages: MediaFile[]
  archived: boolean
}>()

const emit = defineEmits<{
  'update:tags': [value: string[]]
  uploadCover: [files: UploadFileInfo[]]
  openCoverLibrary: []
  reorderCovers: [orderedIds: string[]]
  removeCover: [id: string]
}>()

const expanded = ref(false)
const dragIndex = ref<number | null>(null)
const dragOverIndex = ref<number | null>(null)

const tagsProxy = computed({
  get: () => props.tags,
  set: (value: string[]) => emit('update:tags', value),
})

function onDragStart(index: number, event: DragEvent) {
  if (props.archived) return
  dragIndex.value = index
  event.dataTransfer!.effectAllowed = 'move'
  event.dataTransfer!.setData('text/plain', String(index))
}

function onDragOver(index: number) {
  if (dragIndex.value === null || dragIndex.value === index) return
  dragOverIndex.value = index
}

function onDragLeave() {
  dragOverIndex.value = null
}

function onDrop(index: number) {
  dragOverIndex.value = null
  if (dragIndex.value === null || dragIndex.value === index) return
  const from = dragIndex.value
  dragIndex.value = null
  const ordered = props.coverImages.map((image) => image.id)
  const [moved] = ordered.splice(from, 1)
  ordered.splice(index, 0, moved)
  emit('reorderCovers', ordered)
}

function onDragEnd() {
  dragIndex.value = null
  dragOverIndex.value = null
}
</script>

<template>
  <section class="article-settings">
    <button
      class="settings-summary"
      type="button"
      :aria-expanded="expanded"
      :aria-label="expanded ? '收起文章设置' : '展开文章设置'"
      :title="expanded ? '收起文章设置' : '展开文章设置'"
      @click="expanded = !expanded"
    >
      <span class="summary-cover">
        <img v-if="coverImages[0]" :src="coverImages[0].thumbnailUrl || coverImages[0].url" alt="" />
        <span v-else class="cover-placeholder">封面</span>
      </span>
      <span class="summary-main">
        <span class="summary-title">文章设置</span>
        <span class="summary-meta">封面 {{ coverImages.length }}/6 · 标签 {{ tags.length }}</span>
      </span>
      <span class="summary-toggle">
        <span class="chevron-icon" aria-hidden="true">{{ expanded ? '«' : '»' }}</span>
      </span>
    </button>

    <div v-if="expanded" class="settings-body">
      <div class="setting-row">
        <div class="setting-head">
          <div>
            <div class="setting-title">封面图片</div>
            <div class="setting-hint">最多 6 张，可本地上传，也可从素材库选择。</div>
          </div>
          <div v-if="!archived" class="cover-actions">
            <n-upload :show-file-list="false" @update:file-list="emit('uploadCover', $event)">
              <n-button size="small">上传封面</n-button>
            </n-upload>
            <n-button size="small" @click="emit('openCoverLibrary')">从素材库选图</n-button>
          </div>
        </div>

        <div v-if="coverImages.length" class="cover-thumbs">
          <div
            v-for="(image, index) in coverImages.slice(0, 6)"
            :key="image.id"
            :class="['cover-thumb-wrap', { 'is-dragging': dragIndex === index, 'is-over': dragOverIndex === index }]"
            :draggable="!archived"
            @dragstart="onDragStart(index, $event)"
            @dragover.prevent="onDragOver(index)"
            @dragleave="onDragLeave"
            @drop="onDrop(index)"
            @dragend="onDragEnd"
          >
            <n-image :src="image.thumbnailUrl || image.url" width="92" height="68" object-fit="cover" class="cover-thumb" />
            <button
              v-if="!archived"
              class="cover-remove"
              type="button"
              title="移除封面"
              @click="emit('removeCover', image.id)"
            >
              &times;
            </button>
          </div>
        </div>
        <div v-else class="settings-empty">暂无封面图片。</div>
      </div>

      <div class="setting-row">
        <div class="setting-title">关键词 / 标签</div>
        <tag-input v-model:model-value="tagsProxy" placeholder="输入后按 Enter 确认" :disabled="archived" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.article-settings {
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  background: #fffdf8;
  overflow: hidden;
}

.settings-summary {
  width: 100%;
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 12px;
  align-items: center;
  padding: 10px 12px;
  border: none;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.summary-cover {
  width: 48px;
  height: 36px;
  border-radius: var(--vs-radius);
  overflow: hidden;
  background: var(--vs-bg);
  border: 1px solid var(--vs-border-light);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--vs-text-muted);
  font-size: 12px;
}

.summary-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.summary-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.summary-title,
.setting-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--vs-text);
}

.summary-meta,
.setting-hint,
.settings-empty {
  font-size: 12px;
  color: var(--vs-text-secondary);
}

.summary-toggle,
.chevron-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.summary-toggle {
  width: 28px;
  height: 28px;
  border: 1px solid var(--vs-border);
  border-radius: 8px;
  background: #fff;
  color: var(--vs-text);
}

.chevron-icon {
  width: 18px;
  height: 18px;
  color: var(--vs-text-secondary);
  font-size: 18px;
  line-height: 1;
}

.settings-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 0 12px 12px;
}

.setting-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.setting-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.cover-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.cover-thumbs {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.cover-thumb-wrap {
  position: relative;
  display: inline-flex;
  border-radius: var(--vs-radius);
  cursor: grab;
  transition: opacity 0.15s, transform 0.15s;
}

.cover-thumb-wrap:active {
  cursor: grabbing;
}

.cover-thumb-wrap.is-dragging {
  opacity: 0.45;
}

.cover-thumb-wrap.is-over {
  transform: translateX(4px);
}

.cover-thumb-wrap.is-over::before {
  content: '';
  position: absolute;
  left: -5px;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--vs-primary);
  border-radius: 1px;
  z-index: 2;
}

.cover-thumb {
  border-radius: var(--vs-radius);
}

.cover-remove {
  position: absolute;
  top: -7px;
  right: -7px;
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--vs-border);
  border-radius: 50%;
  background: #fff;
  color: var(--vs-text-secondary);
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
}

.cover-remove:hover {
  background: #e74c3c;
  border-color: #e74c3c;
  color: #fff;
}

@media (max-width: 700px) {
  .setting-head {
    flex-direction: column;
  }
}
</style>
