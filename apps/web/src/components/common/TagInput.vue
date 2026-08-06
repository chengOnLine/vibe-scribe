<script setup lang="ts">
import { ref } from 'vue'
import { NInput, NTag } from 'naive-ui'

/**
 * 关键词 chip 输入：
 * - Enter / 中英文逗号 / 点确定 生成标签
 * - 去重、空串不生成、可逐个移除
 */
const props = withDefaults(
  defineProps<{
    modelValue: string[]
    placeholder?: string
    max?: number
  }>(),
  { placeholder: '输入后按 Enter 或逗号确认', max: 20 },
)
const emit = defineEmits<{ 'update:modelValue': [string[]] }>()

const draft = ref('')

function commit() {
  const text = draft.value.trim()
  if (!text) return
  const tags = props.modelValue
  const next = [...tags]
  for (const part of text.split(/[,，]/)) {
    const v = part.trim()
    if (v && !next.includes(v) && next.length < props.max) next.push(v)
  }
  if (next.length !== tags.length) emit('update:modelValue', next)
  draft.value = ''
}

function remove(tag: string) {
  emit(
    'update:modelValue',
    props.modelValue.filter((t) => t !== tag),
  )
}
</script>

<template>
  <div class="tag-input">
    <div v-for="t in modelValue" :key="t" class="tag-item">
      <n-tag closable size="small" @close="remove(t)">{{ t }}</n-tag>
    </div>
    <n-input
      v-model:value="draft"
      :placeholder="placeholder"
      size="small"
      style="max-width: 180px"
      @keydown.enter.prevent="commit"
      @keydown="(e: KeyboardEvent) => {
        if (e.key === ',' || e.key === '，') { e.preventDefault(); commit() }
      }"
    />
  </div>
</template>

<style scoped>
.tag-input {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
</style>
