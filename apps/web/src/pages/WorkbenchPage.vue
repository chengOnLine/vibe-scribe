<script setup lang="ts">
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
</script>

<template>
  <MainLayout>
    <ModuleHeader
      index="02"
      title="创作工作台"
      description="围绕单篇文章进行写作、AI 生成与版本管理"
    />
    <n-empty description="创作工作台开发中（Phase 1）" />
  </MainLayout>
</template>
