<script setup lang="ts">
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
</script>

<template>
  <MainLayout>
    <ModuleHeader
      index="06"
      title="风格管理"
      description="管控 AI 生成文章的表达质量"
    />
    <n-empty description="风格管理开发中（Phase 1）" />
  </MainLayout>
</template>
