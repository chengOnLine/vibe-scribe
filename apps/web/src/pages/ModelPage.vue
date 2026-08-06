<script setup lang="ts">
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
</script>

<template>
  <MainLayout>
    <ModuleHeader
      index="08"
      title="模型管理"
      description="管理协议、模型名称、Base URL 与 API Key"
    />
    <n-empty description="模型管理开发中（Phase 1）" />
  </MainLayout>
</template>
