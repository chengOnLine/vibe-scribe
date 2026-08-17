<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NButton, NEmpty, NImage, NModal, NSpin } from 'naive-ui'
import { materialApi } from '@/services/material.api'
import type { MediaFile } from '@vibe-scribe/shared'

const props = withDefaults(
  defineProps<{
    show: boolean
    selectedIds: string[]
    saving?: boolean
  }>(),
  { saving: false },
)

const emit = defineEmits<{
  'update:show': [value: boolean]
  confirm: [ids: string[]]
}>()

interface MediaPackImages {
  id: string
  title: string
  images: MediaFile[]
}

const loading = ref(false)
const loaded = ref(false)
const packs = ref<MediaPackImages[]>([])
const activePackId = ref<string | null>(null)
const selected = ref<string[]>([])
const limitHint = ref('')

const activePack = computed(() => packs.value.find((pack) => pack.id === activePackId.value))

async function load() {
  loading.value = true
  try {
    const response = await materialApi.list({ page: 1, pageSize: 50, type: 'media_pack' })
    const data = response.data as { items: { id: string; title: string; mediaFiles?: MediaFile[] }[] }
    packs.value = data.items.map((pack) => ({
      id: pack.id,
      title: pack.title,
      images: (pack.mediaFiles ?? []).filter((file) => file.kind === 'image'),
    }))
    activePackId.value = packs.value[0]?.id ?? null
    loaded.value = true
  } finally {
    loading.value = false
  }
}

function toggleImage(id: string) {
  const existingIndex = selected.value.indexOf(id)
  if (existingIndex >= 0) {
    selected.value.splice(existingIndex, 1)
    return
  }
  if (selected.value.length >= 6) {
    limitHint.value = '封面最多 6 张'
    return
  }
  limitHint.value = ''
  selected.value.push(id)
}

function confirm() {
  emit('confirm', [...selected.value])
}

watch(
  () => props.show,
  (show) => {
    if (!show) return
    selected.value = [...props.selectedIds]
    limitHint.value = ''
    if (!loaded.value) void load()
  },
)
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    title="从素材库选封面"
    class="cover-library-modal"
    @update:show="emit('update:show', $event)"
  >
    <n-spin :show="loading">
      <div class="cover-library-layout">
        <aside class="pack-tabs">
          <button
            v-for="pack in packs"
            :key="pack.id"
            :class="['pack-tab', { active: activePackId === pack.id }]"
            type="button"
            @click="activePackId = pack.id"
          >
            <span class="pack-title">{{ pack.title }}</span>
            <span class="pack-count">{{ pack.images.length }} 图</span>
          </button>
          <n-empty v-if="!packs.length && !loading" description="暂无媒体包" size="small" />
        </aside>

        <section class="image-grid">
          <button
            v-for="image in activePack?.images ?? []"
            :key="image.id"
            :class="['image-card', { selected: selected.includes(image.id) }]"
            type="button"
            @click="toggleImage(image.id)"
          >
            <n-image :src="image.thumbnailUrl || image.url" width="100%" height="100%" object-fit="cover" preview-disabled />
            <span v-if="selected.includes(image.id)" class="image-check">✓</span>
          </button>
          <n-empty v-if="activePack && !activePack.images.length" description="该媒体包暂无图片" size="small" />
          <n-empty v-if="!activePack && !loading" description="请选择媒体包" size="small" />
        </section>
      </div>
    </n-spin>

    <div class="cover-library-footer">
      <span class="selected-count">已选 {{ selected.length }}/6</span>
      <span v-if="limitHint" class="limit-hint">{{ limitHint }}</span>
      <n-button @click="emit('update:show', false)">取消</n-button>
      <n-button type="primary" :loading="saving" @click="confirm">确认选图</n-button>
    </div>
  </n-modal>
</template>

<style scoped>
:global(.cover-library-modal) {
  width: min(860px, calc(100vw - 32px));
}

.cover-library-layout {
  min-height: 380px;
  display: grid;
  grid-template-columns: 210px 1fr;
  gap: 16px;
}

.pack-tabs {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 56vh;
  overflow: auto;
  padding-right: 4px;
}

.pack-tab {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius);
  background: #fff;
  color: var(--vs-text);
  text-align: left;
  cursor: pointer;
}

.pack-tab:hover,
.pack-tab.active {
  border-color: var(--vs-primary-soft-border);
  background: var(--vs-primary-soft);
}

.pack-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 700;
}

.pack-count,
.selected-count,
.limit-hint {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--vs-text-secondary);
}

.limit-hint {
  color: #c76528;
}

.image-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
  gap: 10px;
  align-content: start;
  max-height: 56vh;
  overflow: auto;
  padding-right: 4px;
}

.image-card {
  position: relative;
  aspect-ratio: 4 / 3;
  border: 2px solid transparent;
  border-radius: var(--vs-radius);
  overflow: hidden;
  padding: 0;
  background: var(--vs-bg);
  cursor: pointer;
}

.image-card.selected {
  border-color: var(--vs-primary);
}

.image-check {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--vs-primary);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}

.cover-library-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--vs-border);
}

.selected-count {
  margin-right: auto;
}

@media (max-width: 700px) {
  .cover-library-layout {
    grid-template-columns: 1fr;
  }

  .pack-tabs {
    max-height: none;
  }
}
</style>
