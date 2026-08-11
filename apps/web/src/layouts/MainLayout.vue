<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NLayout, NLayoutContent, NLayoutSider } from 'naive-ui'
import logo from '../assets/logo.png?url'

interface NavItem {
  key: string
  label: string
}

// Figma 设计稿的导航顺序
const navItems: NavItem[] = [
  { key: '/',               label: '首页' },
  { key: '/hotspots',       label: '热点雷达' },
  { key: '/materials',      label: '素材管理' },
  { key: '/articles',       label: '文章管理' },
  { key: '/strategies',     label: '内容策略' },
  { key: '/styles',         label: '风格管理' },
  { key: '/sources',        label: '信源管理' },
  { key: '/models',         label: '模型管理' },
  { key: '/scheduled-tasks', label: '定时任务' },
  { key: '/operation-logs',  label: '日志管理' },
]

const route = useRoute()
const router = useRouter()

const activeKey = computed(() => {
  if (route.path.startsWith('/workbench')) return '/workbench'
  return route.path
})

function navigate(key: string) {
  if (key === '/workbench') {
    window.open('/workbench', '_blank')
    return
  }
  router.push(key)
}

function isActive(key: string) {
  return activeKey.value === key
}
</script>

<template>
  <n-layout has-sider style="height: 100vh; overflow: hidden">
    <!-- 侧栏：实色背景 + 右侧 border 分割 -->
    <n-layout-sider
      :width="248"
      :collapsed-width="64"
      collapse-mode="width"
    >
      <div class="sider-inner">
        <!-- 品牌区 -->
        <div class="brand">
          <img :src="logo" alt="Vibe Scribe" class="brand-logo" />
          <div class="brand-text">
            <strong class="brand-name">Vibe Scribe</strong>
            <span class="brand-sub">核心创作闭环原型</span>
          </div>
        </div>

        <!-- 导航标签 -->
        <div class="nav-label">核心模块</div>

        <!-- 导航列表 -->
        <nav class="nav-list">
          <div
            v-for="(item, i) in navItems"
            :key="item.key"
            :class="['nav-item', { active: isActive(item.key), first: i === 0 }]"
            @click="navigate(item.key)"
          >
            <span class="nav-item-label">{{ item.label }}</span>
          </div>
        </nav>

        <!-- 闭环规则提示 -->
        <div class="loop-note">
          闭环规则：文章类热点可转素材，也可直接引用到工作台；直接引用会自动保存到素材库。
        </div>
      </div>
    </n-layout-sider>

    <!-- 主内容区：flex 列，页面自行用 .page-top（固定）+ .page-scroll（内部滚动）切分 -->
    <n-layout-content
      :content-style="{
        padding: 'var(--vs-content-padding)',
        height: '100%',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }"
    >
      <slot />
    </n-layout-content>
  </n-layout>
</template>

<style scoped>
/* — 侧栏 — */
:deep(.n-layout-sider) {
  background: var(--vs-surface);
  border-right: 1px solid var(--vs-border);
}

.sider-inner {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 24px 18px;
  overflow: hidden;
}

/* — 品牌区 — */
.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-mark {
  width: 42px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--vs-brand-bg);
  border: 1px solid var(--vs-border-light);
  border-radius: var(--vs-radius);
  font-family: 'Microsoft YaHei', sans-serif;
  font-weight: 700;
  font-size: 16px;
  color: var(--vs-brand-text);
  flex-shrink: 0;
}

.brand-logo {
  width: 36px;
  height: 36px;
  object-fit: contain;
  flex-shrink: 0;
}

.brand-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.brand-name {
  font-size: 16px;
  font-weight: 700;
  color: var(--vs-text);
  line-height: 1.2;
}

.brand-sub {
  font-size: 12px;
  font-weight: 400;
  color: var(--vs-text-secondary);
}

/* — 导航标签 — */
.nav-label {
  padding: 28px 0 0;
  font-size: 12px;
  font-weight: 400;
  color: var(--vs-text-secondary);
}

/* — 导航列表 — 菜单整体固定，列表超长时仅列表内部滚动 */
.nav-list {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  margin-top: 0;
}

.nav-item {
  display: flex;
  align-items: center;
  padding: 12px 10px;
  border-radius: var(--vs-radius);
  cursor: pointer;
  transition: background 0.15s;
  user-select: none;
}

.nav-item.first {
  padding: 20px 10px 12px;
}

.nav-item:hover {
  background: rgb(0 0 0 / 3%);
}

.nav-item.active {
  background: var(--vs-nav-active-bg);
}

.nav-item-label {
  font-size: 16px;
  font-weight: 400;
  color: var(--vs-text);
}

.nav-item.active .nav-item-label {
  font-weight: 700;
}

/* — 闭环规则 — */
.loop-note {
  margin-top: auto;
  padding: 13px 14px;
  background: var(--vs-loop-bg);
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius);
  font-size: 13px;
  font-weight: 400;
  line-height: 1.6;
  color: var(--vs-loop-text);
}

:deep(.n-layout-sider-scroll-container) {
  height: 100%;
  overflow: hidden;
}

/* 主内容区 border-left 在 sider 上用 border-right 已覆盖 */
:deep(.n-layout-content) {
  background: var(--vs-bg);
}
</style>
