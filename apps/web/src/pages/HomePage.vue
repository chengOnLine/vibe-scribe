<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { NButton, NEmpty, NSpin, NStatistic, NTag } from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import { dashboardApi, type DashboardData } from '@/services/dashboard.api'
import type { Opportunity } from '@vibe-scribe/shared'

const router = useRouter()
const message = useMessage()
const loading = ref(false)
const refreshing = ref(false)
const data = ref<DashboardData | null>(null)

async function fetchDashboard() {
  loading.value = true
  try {
    const res = await dashboardApi.summary()
    data.value = res.data
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

async function refresh() {
  refreshing.value = true
  try {
    const res = await dashboardApi.refresh(10)
    if (data.value) {
      data.value.recommendations = res.data.items
    }
    message.success('推荐已刷新')
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    refreshing.value = false
  }
}

async function startWriting(rec: Opportunity) {
  try {
    const res = await dashboardApi.startWriting(rec.id)
    const data2 = res.data as { articleId: string }
    window.open(`/workbench/${data2.articleId}`, '_blank')
  } catch (e) {
    message.error((e as Error).message)
  }
}

onMounted(fetchDashboard)
</script>

<template>
  <MainLayout>
    <div class="page-top">
      <ModuleHeader index="00" title="首页" description="基于当前内容策略与热点推荐创作角度">
        <template #actions>
          <n-button size="small" type="primary" :loading="refreshing" @click="refresh">刷新推荐</n-button>
          <n-button size="small" class="btn-outline" @click="router.push('/strategies')">管理内容策略</n-button>
          <n-button size="small" class="btn-outline" @click="router.push('/hotspots')">查看热点雷达</n-button>
        </template>
      </ModuleHeader>
    </div>

    <div class="page-scroll">
    <n-spin :show="loading">
      <template v-if="data">
        <div class="surface-card">
          <div class="stats-row">
            <n-statistic label="当前策略" :value="data.currentStrategyName ?? '未设置'">
              <template #suffix>
                <n-tag v-if="!data.currentStrategyName" size="small" type="warning">请到内容策略设置</n-tag>
              </template>
            </n-statistic>
            <n-statistic label="热点候选" :value="data.hotspotCount" />
            <n-statistic label="推荐角度" :value="data.opportunityCount" />
            <n-statistic label="可用素材" :value="data.materialCount" />
          </div>

          <div class="rec-section">
          <h3>推荐创作角度</h3>
          <n-empty v-if="!data.recommendations.length" description="暂无推荐，点击刷新推荐" />
          <div v-else class="rec-list">
            <div v-for="rec in data.recommendations" :key="rec.id" class="rec-item">
              <div class="rec-head">
                <span class="rec-title">{{ rec.title }}</span>
                <n-tag size="small" type="primary">推荐分 {{ rec.score }}</n-tag>
              </div>
              <div class="rec-angle">{{ rec.angle }}</div>
              <div class="rec-meta">
                <span v-if="rec.strategyName">策略：{{ rec.strategyName }}</span>
                <span v-if="rec.hotspotCount">关联 {{ rec.hotspotCount }} 个热点</span>
                <span v-if="rec.reason">{{ rec.reason }}</span>
              </div>
              <div class="rec-actions">
                <n-button size="small" type="primary" @click="startWriting(rec)">去创作</n-button>
              </div>
            </div>
          </div>
        </div>
        </div>
      </template>
    </n-spin>
    </div>
  </MainLayout>
</template>

<style scoped>
.surface-card {
  padding: 16px;
  background: var(--vs-surface);
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
}
.stats-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 16px;
  margin-bottom: 20px;
}
.rec-section h3 {
  font-size: 16px;
  margin-bottom: 12px;
}
.rec-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.rec-item {
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius);
  padding: 14px;
  background: var(--vs-surface);
}
.rec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.rec-title {
  font-weight: 600;
}
.rec-angle {
  font-size: 13px;
  color: var(--vs-primary);
  margin-top: 6px;
}
.rec-meta {
  display: flex;
  gap: 12px;
  font-size: 12px;
  color: var(--vs-text-secondary);
  margin-top: 8px;
  flex-wrap: wrap;
}
.rec-actions {
  margin-top: 10px;
}

:deep(.btn-outline.n-button) { background: #fff; border: 1px solid var(--vs-border); color: var(--vs-text); border-radius: var(--vs-radius); }
:deep(.btn-outline.n-button:hover) { border-color: var(--vs-primary); color: var(--vs-primary); }
</style>
