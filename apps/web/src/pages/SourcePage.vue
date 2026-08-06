<script setup lang="ts">
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
</script>

<template>
  <MainLayout>
    <ModuleHeader
      index="07"
      title="信源管理"
      description="管理信源名称、状态、类型、地址与可信度"
    />
    <n-empty description="信源管理开发中（Phase 1）" />
  </MainLayout>
</template>
