<script setup lang="ts">
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
</script>

<template>
  <MainLayout>
    <ModuleHeader
      index="04"
      title="热点雷达"
      description="搜索与发现文章类热点，选择后带入创作"
    />
    <n-empty description="热点雷达开发中（Phase 2）" />
  </MainLayout>
</template>
