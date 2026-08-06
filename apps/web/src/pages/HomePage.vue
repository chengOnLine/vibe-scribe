<script setup lang="ts">
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
</script>

<template>
  <MainLayout>
    <ModuleHeader
      index="00"
      title="首页"
      description="基于当前内容策略与热点推荐创作角度"
      :meta="['当前策略', '热点候选', '推荐角度', '可用素材']"
    />
    <n-empty description="首页推荐开发中（Phase 2）" />
  </MainLayout>
</template>
