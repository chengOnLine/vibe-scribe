<script setup lang="ts">
defineProps<{
  index?: string
  title: string
  description?: string
  meta?: string[]
}>()
</script>

<template>
  <div class="module-header">
    <div class="module-header-main">
      <div class="module-header-title">
        <span v-if="index" class="module-index">{{ index }}</span>
        <h2>{{ title }}</h2>
      </div>
      <p v-if="description" class="module-desc">{{ description }}</p>
      <div v-if="meta?.length" class="module-meta">
        <span v-for="m in meta" :key="m" class="module-meta-item">{{ m }}</span>
      </div>
    </div>
    <div v-if="$slots.actions" class="module-header-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
.module-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}
.module-header-title {
  display: flex;
  align-items: center;
  gap: 10px;
}
.module-index {
  font-size: 12px;
  color: var(--vs-primary);
  background: var(--vs-primary-soft);
  border-radius: 4px;
  padding: 2px 6px;
  font-family: ui-monospace, monospace;
}
.module-header h2 {
  font-size: 22px;
  color: var(--vs-text);
}
.module-desc {
  margin-top: 6px;
  font-size: 13px;
  color: var(--vs-text-secondary);
}
.module-meta {
  margin-top: 8px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.module-meta-item {
  font-size: 12px;
  color: var(--vs-text-secondary);
  background: var(--vs-bg);
  border: 1px solid var(--vs-border);
  border-radius: 4px;
  padding: 2px 8px;
}
.module-header-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}
</style>
