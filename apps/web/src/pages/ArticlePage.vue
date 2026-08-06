<script setup lang="ts">
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
</script>

<template>
  <MainLayout>
    <ModuleHeader
      index="01"
      title="文章管理"
      description="统一管理灵感、待起稿、草稿、已完成、已归档文章"
    />
    <n-empty description="文章管理开发中（Phase 1）" />
  </MainLayout>
</template>
