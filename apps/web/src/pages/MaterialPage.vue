<script setup lang="ts">
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
</script>

<template>
  <MainLayout>
    <ModuleHeader
      index="03"
      title="素材管理"
      description="管理媒体包与文章素材，维护关键词、来源与引用关系"
    />
    <n-empty description="素材管理开发中（Phase 1）" />
  </MainLayout>
</template>
