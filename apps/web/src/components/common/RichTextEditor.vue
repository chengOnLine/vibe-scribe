<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Editor, Toolbar } from '@wangeditor/editor-for-vue'
import type { IDomEditor, IToolbarConfig, IEditorConfig } from '@wangeditor/editor'
import '@wangeditor/editor/dist/css/style.css'

/**
 * 富文本正文编辑器（wangEditor v5 封装）：
 * - v-model 双向绑定 HTML 字符串
 * - 外部改动（如 AI 生成后写入）通过 modelValue 同步 setHtml
 * - disabled 时只读
 */
const props = withDefaults(
  defineProps<{
    modelValue: string
    placeholder?: string
    disabled?: boolean
  }>(),
  { placeholder: '选择素材后点击 AI 一键生成初稿，或直接开始写。', disabled: false },
)
const emit = defineEmits<{ 'update:modelValue': [string] }>()

const editorRef = shallowRef<IDomEditor | null>(null)
const valueHtml = ref(props.modelValue)

const toolbarConfig: Partial<IToolbarConfig> = {}
const editorConfig: Partial<IEditorConfig> = { placeholder: props.placeholder }

function handleCreated(editor: IDomEditor) {
  editorRef.value = editor
}

// 父级写入（AI 生成 / 加载旧文章）→ 同步到编辑器
watch(
  () => props.modelValue,
  (val) => {
    valueHtml.value = val ?? ''
  },
)

// 内部变化（用户编辑）→ 通知父级
watch(valueHtml, (val) => emit('update:modelValue', val))

// 只读切换
watch(
  () => props.disabled,
  (v) => {
    if (!editorRef.value) return
    if (v) editorRef.value.disable()
    else editorRef.value.enable()
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  editorRef.value?.destroy()
})
</script>

<template>
  <div :class="['rich-editor', { 'is-disabled': disabled }]">
    <Toolbar
      class="rich-editor-toolbar"
      :editor="editorRef"
      :default-config="toolbarConfig"
      mode="default"
    />
    <Editor
      v-model="valueHtml"
      class="rich-editor-body"
      :default-config="editorConfig"
      mode="default"
      @on-created="handleCreated"
    />
  </div>
</template>

<style scoped>
/* 编辑器占满父级剩余高度：父级需为定高 flex 列（工作台 surface-body 已是）
   最小高度 320px，内容超出时由编辑器内部滚动 */
.rich-editor {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 320px;
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius);
  overflow: hidden;
  background: #fff;
}

.rich-editor-toolbar {
  flex-shrink: 0;
  border-bottom: 1px solid var(--vs-border-light);
}

.rich-editor-body {
  flex: 1;
  min-height: 0;
  /* 覆盖 wangEditor 绑定写入的 inline height，跟随 flex 布局 */
  height: 100% !important;
  overflow-y: hidden;
}

.rich-editor :deep(.w-e-scroll) {
  height: 100%;
}

.rich-editor.is-disabled {
  background: var(--vs-bg);
  opacity: 0.7;
}
</style>
