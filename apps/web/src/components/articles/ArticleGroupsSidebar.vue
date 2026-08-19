<script setup lang="ts">
import type { ArticleGroup } from '@vibe-scribe/shared'

defineProps<{
  groups: ArticleGroup[]
  selectedGroupId: string | null
}>()

const emit = defineEmits<{
  select: [groupId: string | null]
  create: []
  edit: [group: ArticleGroup]
  remove: [group: ArticleGroup]
}>()
</script>

<template>
  <aside class="groups-sidebar" aria-label="文章分组">
    <div class="groups-head">
      <span class="groups-title">分组</span>
      <button
        type="button"
        class="group-add"
        data-testid="create-group"
        aria-label="新建分组"
        title="新建分组"
        @click="emit('create')"
      >+</button>
    </div>

    <button
      type="button"
      class="group-item"
      data-testid="group-item"
      :class="{ active: selectedGroupId === null }"
      @click="emit('select', null)"
    >全部</button>

    <div v-for="group in groups" :key="group.id" class="group-row">
      <button
        type="button"
        class="group-item"
        data-testid="group-item"
        :class="{ active: selectedGroupId === group.id }"
        @click="emit('select', group.id)"
      >
        <span
          v-if="group.color"
          class="group-dot"
          :style="{ background: group.color }"
          aria-hidden="true"
        ></span>
        <span class="group-name">{{ group.name }}</span>
        <span class="group-count">{{ group.articleCount ?? 0 }}</span>
      </button>
      <button
        type="button"
        class="group-more"
        aria-label="分组操作"
        title="重命名 / 改色 / 删除"
        @click.stop="emit('edit', group)"
      >⋯</button>
    </div>

    <div v-if="!groups.length" class="groups-empty">暂无分组，点击 + 新建</div>
  </aside>
</template>

<style scoped>
.groups-sidebar {
  width: 220px;
  flex-shrink: 0;
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  background: var(--vs-surface);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-y: auto;
}
.groups-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px 6px;
}
.groups-title { font-size: 13px; font-weight: 600; color: var(--vs-text); }
.group-add {
  width: 24px; height: 24px; border: 1px solid var(--vs-border); border-radius: 6px;
  background: transparent; color: var(--vs-text-secondary); cursor: pointer; font-size: 16px; line-height: 1;
}
.group-add:hover { border-color: var(--vs-primary); color: var(--vs-primary); }
.group-row { position: relative; }
.group-item {
  width: 100%; display: flex; align-items: center; gap: 8px;
  height: 32px; padding: 0 10px; border: 1px solid transparent; border-radius: 8px;
  background: transparent; color: var(--vs-text); font-size: 13px; cursor: pointer; text-align: left;
}
.group-item:hover { background: var(--vs-bg); }
.group-item.active { background: var(--vs-primary); border-color: var(--vs-primary); color: #fff; }
.group-item.active .group-count { color: rgba(255,255,255,0.85); }
.group-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.group-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.group-count { font-size: 11px; color: var(--vs-text-secondary); }
.group-more {
  position: absolute; right: 4px; top: 50%; transform: translateY(-50%);
  width: 22px; height: 22px; border: 0; border-radius: 6px; background: transparent;
  color: var(--vs-text-secondary); cursor: pointer; opacity: 0; font-size: 14px; line-height: 1;
}
.group-row:hover .group-more { opacity: 1; }
.group-more:hover { background: var(--vs-bg); color: var(--vs-text); }
.groups-empty { padding: 8px 4px; font-size: 12px; color: var(--vs-text-muted); }
</style>
