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
        <h1>{{ title }}</h1>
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
  padding: 15.8px;
  margin-bottom: 16px;
  background: var(--vs-surface);
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
}

.module-header-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.module-index {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--vs-primary);
  border-radius: var(--vs-radius);
  font-family: ui-monospace, monospace;
  font-weight: 700;
  font-size: 12px;
  color: var(--vs-surface);
  flex-shrink: 0;
}

.module-header h1 {
  font-size: 19px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--vs-text);
}

.module-desc {
  margin-top: 6px;
  font-size: 12px;
  font-weight: 400;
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
  font-weight: 400;
  color: var(--vs-text-secondary);
  background: var(--vs-bg);
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius);
  padding: 2px 8px;
}

.module-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
</style>
