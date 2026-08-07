<script setup lang="ts">
import { ref } from 'vue'

/**
 * 内嵌 chip 输入：
 * - 标签显示在输入框内，与光标同行
 * - Enter / 中英文逗号 生成标签
 * - Backspace 在空输入时删除最后一个标签
 * - 去重、空串不生成、可逐个移除
 * - 输入框高度随标签自动调整
 */
const props = withDefaults(
  defineProps<{
    modelValue: string[]
    placeholder?: string
    max?: number
    disabled?: boolean
  }>(),
  { placeholder: '输入后按 Enter 确认', max: 20, disabled: false },
)
const emit = defineEmits<{ 'update:modelValue': [string[]] }>()

const draft = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

function focusInput() {
  inputRef.value?.focus()
}

function commit() {
  const text = draft.value.trim()
  if (!text) return
  const next = [...props.modelValue]
  for (const part of text.split(/[,，]/)) {
    const v = part.trim()
    if (v && !next.includes(v) && next.length < props.max) next.push(v)
  }
  if (next.length !== props.modelValue.length) emit('update:modelValue', next)
  draft.value = ''
}

function remove(tag: string) {
  emit(
    'update:modelValue',
    props.modelValue.filter((t) => t !== tag),
  )
}

function handleBackspace() {
  if (draft.value === '' && props.modelValue.length) {
    remove(props.modelValue[props.modelValue.length - 1])
  }
}
</script>

<template>
  <div :class="['chip-input', { 'is-disabled': disabled }]" @click="disabled ? undefined : focusInput()">
    <span v-for="t in modelValue" :key="t" class="chip">
      {{ t }}
      <button v-if="!disabled" class="chip-close" @click.stop="remove(t)" tabindex="-1">&times;</button>
    </span>
    <input
      v-if="!disabled"
      ref="inputRef"
      v-model="draft"
      :placeholder="modelValue.length ? '' : placeholder"
      class="chip-input-field"
      @keydown.enter.prevent="commit"
      @keydown.backspace="handleBackspace"
      @keydown="(e: KeyboardEvent) => {
        if (e.key === ',' || e.key === '，') { e.preventDefault(); commit() }
      }"
    />
  </div>
</template>

<style scoped>
.chip-input {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  padding: 6px 10px;
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius);
  background: #fff;
  min-height: 36px;
  cursor: text;
  width: 100%;
  box-sizing: border-box;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  background: var(--vs-chip-bg);
  border: 1px solid var(--vs-border-light);
  border-radius: 999px;
  font-size: 12px;
  color: var(--vs-chip-text);
  white-space: nowrap;
  user-select: none;
}

.chip-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--vs-text-muted);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  padding: 0;
}

.chip-close:hover {
  background: var(--vs-border-light);
  color: var(--vs-text);
}

.chip-input-field {
  flex: 1;
  min-width: 80px;
  border: none;
  outline: none;
  font-size: 13px;
  color: var(--vs-text);
  background: transparent;
  line-height: 24px;
  padding: 0;
}

.chip-input-field::placeholder {
  color: var(--vs-text-muted);
}

.chip-input.is-disabled {
  background: var(--vs-bg);
  cursor: default;
  opacity: 0.7;
}
</style>
