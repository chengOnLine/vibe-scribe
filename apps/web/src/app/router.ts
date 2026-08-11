import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/pages/HomePage.vue'),
      meta: { title: '首页', index: '00' },
    },
    {
      path: '/articles',
      name: 'articles',
      component: () => import('@/pages/ArticlePage.vue'),
      meta: { title: '文章管理', index: '01' },
    },
    {
      path: '/workbench',
      name: 'workbench-new',
      component: () => import('@/pages/WorkbenchPage.vue'),
      meta: { title: '创作工作台', index: '02' },
    },
    {
      path: '/workbench/:articleId',
      name: 'workbench',
      component: () => import('@/pages/WorkbenchPage.vue'),
      meta: { title: '创作工作台', index: '02' },
    },
    {
      path: '/materials',
      name: 'materials',
      component: () => import('@/pages/MaterialPage.vue'),
      meta: { title: '素材管理', index: '03' },
    },
    {
      path: '/hotspots',
      name: 'hotspots',
      component: () => import('@/pages/HotspotRadarPage.vue'),
      meta: { title: '热点雷达', index: '04' },
    },
    {
      path: '/strategies',
      name: 'strategies',
      component: () => import('@/pages/StrategyPage.vue'),
      meta: { title: '内容策略', index: '05' },
    },
    {
      path: '/styles',
      name: 'styles',
      component: () => import('@/pages/StylePage.vue'),
      meta: { title: '风格管理', index: '06' },
    },
    {
      path: '/sources',
      name: 'sources',
      component: () => import('@/pages/SourcePage.vue'),
      meta: { title: '信源管理', index: '07' },
    },
    {
      path: '/models',
      name: 'models',
      component: () => import('@/pages/ModelPage.vue'),
      meta: { title: '模型管理', index: '08' },
    },
    {
      path: '/scheduled-tasks',
      name: 'scheduled-tasks',
      component: () => import('@/pages/ScheduledTaskPage.vue'),
      meta: { title: '定时任务', index: '09' },
    },
    {
      path: '/operation-logs',
      name: 'operation-logs',
      component: () => import('@/pages/OperationLogPage.vue'),
      meta: { title: '日志管理', index: '10' },
    },
  ],
})

router.afterEach((to) => {
  const title = (to.meta.title as string) ?? ''
  document.title = title ? `${title} · 灵感创伴` : '灵感创伴 Vibe Scribe'
})
