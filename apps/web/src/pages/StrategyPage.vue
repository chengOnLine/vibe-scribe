<script setup lang="ts">
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
</script>

<template>
  <MainLayout>
    <ModuleHeader
      index="05"
      title="内容策略"
      description="管理账号定位、目标受众、内容方向与选题规则"
    />
    <n-empty description="内容策略开发中（Phase 1）" />
  </MainLayout>
</template>
