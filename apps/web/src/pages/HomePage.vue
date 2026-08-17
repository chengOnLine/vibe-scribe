<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NEmpty,
  NSpin,
  NStatistic,
  NTag,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import AiDraftModal from '@/components/common/AiDraftModal.vue'
import { dashboardApi, type DashboardData } from '@/services/dashboard.api'
import {
  applyRecommendationRefresh,
  normalizeDashboardRecommendations,
} from '@/utils/dashboard'
import { opportunitySourceSummary, opportunityStatusHint } from '@/utils/opportunity'
import type { Opportunity } from '@vibe-scribe/shared'

const router = useRouter()
const message = useMessage()
const loading = ref(false)
const refreshing = ref(false)
const data = ref<DashboardData | null>(null)
const expandedIds = ref(new Set<string>())
const draftVisible = ref(false)
const draftRecommendation = ref<Opportunity | null>(null)
const draftRecommendationId = computed(() => {
  const id = draftRecommendation.value?.id
  return id && !id.startsWith('opp-') ? id : undefined
})
const draftHotspotIds = computed(() => {
  const id = draftRecommendation.value?.id
  return id?.startsWith('opp-') ? [id.slice(4)] : []
})

const roleLabels: Record<string, string> = {
  primary: '主热点',
  context: '背景热点',
  evidence: '佐证热点',
}

function toggleExpanded(id: string) {
  const next = new Set(expandedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expandedIds.value = next
}

async function fetchDashboard() {
  loading.value = true
  try {
    const res = await dashboardApi.summary()
    normalizeDashboardRecommendations(res.data)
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
    const res = await dashboardApi.refresh()
    if (data.value) {
      applyRecommendationRefresh(data.value, res.data.items)
    }
    expandedIds.value = new Set()
    message.success('推荐已刷新')
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    refreshing.value = false
  }
}

function startWriting(rec: Opportunity) {
  draftRecommendation.value = rec
  draftVisible.value = true
}

function openCreatedArticle(result: { articleId: string }) {
  window.open(`/workbench/${result.articleId}`, '_blank')
}

onMounted(fetchDashboard)
</script>

<template>
  <MainLayout>
    <div class="page-top">
      <ModuleHeader
        index="00"
        title="首页"
        description="基于当前内容策略与热点推荐创作角度"
      >
        <template #actions>
          <n-button size="small" type="primary" :loading="refreshing" @click="refresh">
            刷新推荐
          </n-button>
          <n-button size="small" class="btn-outline" @click="router.push('/strategies')">
            管理内容策略
          </n-button>
          <n-button size="small" class="btn-outline" @click="router.push('/hotspots')">
            查看热点雷达
          </n-button>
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
                  <n-tag v-if="!data.currentStrategyName" size="small" type="warning">
                    请先设置策略
                  </n-tag>
                </template>
              </n-statistic>
              <n-statistic label="热点候选" :value="data.hotspotCount" />
              <n-statistic label="推荐角度" :value="data.opportunityCount" />
              <n-statistic label="可用素材" :value="data.materialCount" />
            </div>

            <div class="rec-section">
              <h3>推荐创作角度</h3>
              <n-empty
                v-if="!data.recommendations.length"
                description="暂无推荐，点击刷新推荐"
              />
              <div v-else class="rec-list">
                <article v-for="rec in data.recommendations" :key="rec.id" class="rec-item">
                  <div class="rec-head">
                    <span class="rec-title">{{ rec.title }}</span>
                    <div class="rec-badges">
                      <n-tag size="small" type="primary">推荐分 {{ rec.score }}</n-tag>
                      <n-tag size="small" :type="rec.degraded ? 'default' : 'success'">
                        {{ opportunitySourceSummary(rec).label }}
                      </n-tag>
                      <n-tag
                        v-if="opportunityStatusHint(rec)"
                        size="small"
                        type="warning"
                        class="soft-status-tag"
                        :title="opportunityStatusHint(rec)?.detail"
                      >
                        {{ opportunityStatusHint(rec)?.label }}
                      </n-tag>
                    </div>
                  </div>
                  <div class="rec-angle">{{ rec.angle }}</div>
                  <p v-if="rec.reason" class="rec-reason">{{ rec.reason }}</p>
                  <div class="rec-meta">
                    <span v-if="rec.strategyName">策略：{{ rec.strategyName }}</span>
                    <span>关联 {{ rec.hotspotCount }} 个热点</span>
                    <span>来源 {{ opportunitySourceSummary(rec).sourceCount }} 个</span>
                  </div>

                  <div class="rec-actions">
                    <n-button size="small" class="btn-outline" @click="toggleExpanded(rec.id)">
                      {{ expandedIds.has(rec.id) ? '收起热点' : '查看热点' }}
                    </n-button>
                    <n-button size="small" type="primary" @click="startWriting(rec)">
                      AI 起稿
                    </n-button>
                  </div>

                  <div v-if="expandedIds.has(rec.id)" class="evidence-list">
                    <div v-for="hotspot in rec.hotspots" :key="hotspot.id" class="evidence-row">
                      <div>
                        <div class="evidence-title">{{ hotspot.title }}</div>
                        <div class="evidence-meta">
                          <span>{{ roleLabels[hotspot.role] ?? hotspot.role }}</span>
                          <span v-if="hotspot.sourceText">{{ hotspot.sourceText }}</span>
                          <span v-if="hotspot.collectedAt">{{ hotspot.collectedAt }}</span>
                          <span>相关度 {{ hotspot.relevanceScore }}</span>
                        </div>
                      </div>
                      <a
                        v-if="hotspot.sourceUrl"
                        class="evidence-link"
                        :href="hotspot.sourceUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        来源
                      </a>
                    </div>
                  </div>
                </article>
              </div>
            </div>
          </div>
        </template>
      </n-spin>
    </div>

    <AiDraftModal
      v-model:show="draftVisible"
      :recommendation-id="draftRecommendationId"
      :hotspot-ids="draftHotspotIds"
      :source-label="draftRecommendation ? `推荐：${draftRecommendation.title}` : '已选推荐'"
      @created="openCreatedArticle"
    />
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
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.rec-title {
  font-weight: 700;
  color: var(--vs-text);
  line-height: 1.5;
}
.rec-badges {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.soft-status-tag {
  --n-color: #fff8ed;
  --n-border: 1px solid #ead7b8;
  --n-text-color: #8a6527;
  font-weight: 500;
}
.rec-angle {
  font-size: 13px;
  color: var(--vs-primary);
  margin-top: 6px;
}
.rec-reason {
  font-size: 13px;
  color: var(--vs-text-secondary);
  margin-top: 8px;
  line-height: 1.6;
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
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 10px;
}
.evidence-list {
  border-top: 1px solid var(--vs-border-card);
  margin-top: 12px;
  padding-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.evidence-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 8px;
  border-radius: var(--vs-radius);
  background: #fff;
}
.evidence-title {
  font-size: 13px;
  color: var(--vs-text);
  font-weight: 600;
}
.evidence-meta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 4px;
  font-size: 12px;
  color: var(--vs-text-secondary);
}
.evidence-link {
  flex: 0 0 auto;
  font-size: 12px;
  color: var(--vs-primary);
  text-decoration: none;
}

:deep(.btn-outline.n-button) {
  background: #fff;
  border: 1px solid var(--vs-border);
  color: var(--vs-text);
  border-radius: var(--vs-radius);
}
:deep(.btn-outline.n-button:hover) {
  border-color: var(--vs-primary);
  color: var(--vs-primary);
}
</style>
