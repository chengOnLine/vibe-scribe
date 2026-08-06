<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  NLayout,
  NLayoutContent,
  NLayoutSider,
  NMenu,
  type MenuOption,
} from 'naive-ui'

const menuOptions: MenuOption[] = [
  { key: '/', label: '首页' },
  { key: '/articles', label: '文章管理' },
  { key: '/workbench', label: '创作工作台' },
  { key: '/materials', label: '素材管理' },
  { key: '/hotspots', label: '热点雷达' },
  { key: '/strategies', label: '内容策略' },
  { key: '/styles', label: '风格管理' },
  { key: '/sources', label: '信源管理' },
  { key: '/models', label: '模型管理' },
]

const route = useRoute()
const router = useRouter()

const activeKey = computed(() => {
  if (route.path.startsWith('/workbench')) return '/workbench'
  return route.path
})

function handleSelect(key: string) {
  router.push(key)
}
</script>

<template>
  <n-layout has-sider style="min-height: 100vh">
    <n-layout-sider
      bordered
      :width="200"
      :collapsed-width="64"
      collapse-mode="width"
    >
      <div class="brand">
        <div class="brand-name">灵感创伴</div>
        <div class="brand-sub">Vibe Scribe</div>
      </div>
      <n-menu
        :value="activeKey"
        :options="menuOptions"
        @update:value="handleSelect"
      />
    </n-layout-sider>
    <n-layout-content content-style="padding: 24px 32px; max-width: 1280px;">
      <router-view />
    </n-layout-content>
  </n-layout>
</template>

<style scoped>
.brand {
  padding: 20px 20px 12px;
}
.brand-name {
  font-size: 17px;
  font-weight: 600;
  color: var(--vs-primary);
}
.brand-sub {
  font-size: 11px;
  color: var(--vs-text-secondary);
  letter-spacing: 0.5px;
}
</style>
