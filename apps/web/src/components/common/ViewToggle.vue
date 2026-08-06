<script setup lang="ts">
import { NButton, NButtonGroup } from 'naive-ui'

defineProps<{ modelValue: 'grid' | 'list' }>()
const emit = defineEmits<{ 'update:modelValue': ['grid' | 'list'] }>()
</script>

<template>
  <n-button-group size="small">
    <n-button
      :type="modelValue === 'grid' ? 'primary' : 'default'"
      @click="emit('update:modelValue', 'grid')"
    >
      网格
    </n-button>
    <n-button
      :type="modelValue === 'list' ? 'primary' : 'default'"
      @click="emit('update:modelValue', 'list')"
    >
      列表
    </n-button>
  </n-button-group>
</template>
