<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NEmpty,
  NInput,
  NModal,
  NPopconfirm,
  NSpin,
  NTag,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ViewToggle from '@/components/common/ViewToggle.vue'
import AiDraftModal from '@/components/common/AiDraftModal.vue'
import { hotspotApi } from '@/services/hotspot.api'
import { sourceApi } from '@/services/config.api'
import { plainTextToHtml } from '@/utils/richText'
import type { Hotspot, SourceConfig } from '@vibe-scribe/shared'

const message = useMessage()
const items = ref<Hotspot[]>([])
const loading = ref(false)
const total = ref(0)
const viewMode = ref<'grid' | 'list'>('grid')
const selectedIds = ref<string[]>([])
const draftVisible = ref(false)
const detailVisible = ref(false)
const detail = ref<Hotspot | null>(null)
const hasMore = ref(true)
const sentinel = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null

/** 详情正文：旧纯文本自动转段落，新 HTML 原样渲染（均经服务端白名单清洗） */
const bodyHtml = computed(() => plainTextToHtml(detail.value?.body))

function visibleKeywords(item: Hotspot, limit = 3) {
  return (item.keywords ?? []).slice(0, limit)
}

function hiddenKeywordCount(item: Hotspot, limit = 3) {
  return Math.max((item.keywords?.length ?? 0) - limit, 0)
}

// 渠道筛选状态
const sourceFilter = ref<string | null>(null)
const enabledSources = ref<SourceConfig[]>([])
const sourceFilters = computed(() => {
  return [
    { label: '全部', value: null, color: 'default' },
    ...enabledSources.value.map(s => ({
      label: s.name,
      value: s.id,
      color: 'default'
    }))
  ]
})

// 搜索条件
const query = reactive({ page: 1, pageSize: 12, keyword: '', sourceId: undefined as string | undefined, sort: 'heat_desc' as string })

async function fetchList(append = false) {
  loading.value = true
  try {
    const params: Record<string, unknown> = { page: query.page, pageSize: query.pageSize }
    if (query.keyword) params.keyword = query.keyword
    if (query.sourceId) params.sourceId = query.sourceId
    if (query.sort) params.sort = query.sort
    if (sourceFilter.value) params.sourceId = sourceFilter.value

    const res = await hotspotApi.list(params)
    const data = res.data as { items: Hotspot[]; total: number }

    if (append) {
      items.value = [...items.value, ...data.items]
    } else {
      items.value = data.items  // 每次搜索清空现有数据
    }

    total.value = data.total
    hasMore.value = items.value.length < data.total
  } finally {
    loading.value = false
  }
}

function search() {
  query.page = 1
  hasMore.value = true
  items.value = []  // 搜索前清空现有数据
  fetchList()
}

const collecting = ref(false)

async function collect() {
  collecting.value = true
  try {
    // 采集时只从选中的渠道采集
    const params: Record<string, unknown> = {}
    if (sourceFilter.value) {
      params.sourceIds = [sourceFilter.value]
    }

    const res = await hotspotApi.collect(params)
    const data = res.data as { collectedCount: number; skippedCount: number }

    message.success(`采集完成：新增 ${data.collectedCount} 条，跳过 ${data.skippedCount} 条重复`)

    // 采集后清空当前列表并重新搜索
    items.value = []
    query.page = 1
    hasMore.value = true
    fetchList()

    // 如果指定了渠道筛选，采集完成后清空筛选条件，显示所有结果
    if (sourceFilter.value) {
      sourceFilter.value = null
      message.info('已清空渠道筛选，查看所有采集结果')
    }
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    collecting.value = false
  }
}

const cleaning = ref(false)

/** 清理无正文且未被素材引用的热点，清理后刷新列表 */
async function cleanupContentless() {
  cleaning.value = true
  try {
    const res = await hotspotApi.cleanup()
    const data = res.data
    message.success(
      `已清理 ${data.deletedCount} 条无正文热点` +
        (data.skippedReferenced ? `，跳过 ${data.skippedReferenced} 条被引用` : ''),
    )
    query.page = 1
    hasMore.value = true
    items.value = []
    fetchList()
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    cleaning.value = false
  }
}

function toggleSelected(id: string) {
  const idx = selectedIds.value.indexOf(id)
  if (idx >= 0) selectedIds.value.splice(idx, 1)
  else selectedIds.value.push(id)
}

async function openDetail(hotspot: Hotspot) {
  try {
    const res = await hotspotApi.detail(hotspot.id)
    detail.value = res.data
  } catch {
    detail.value = hotspot
  }
  detailVisible.value = true
}

const enriching = ref(false)

/** AI 补全摘要/关键词：调后端富化后刷新详情与列表对应项 */
async function enrich() {
  if (!detail.value) return
  enriching.value = true
  try {
    const res = await hotspotApi.enrich(detail.value.id)
    detail.value = res.data
    const idx = items.value.findIndex((i) => i.id === res.data.id)
    if (idx >= 0) items.value[idx] = res.data
    message.success('AI 已补全摘要与关键词')
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    enriching.value = false
  }
}

async function convertSelected() {
  if (!selectedIds.value.length) return message.warning('请先选择热点')
  const res = await hotspotApi.convertToMaterials(selectedIds.value)
  message.success(`已转为素材（${(res.data as { materialIds: string[] }).materialIds.length} 个）`)
  selectedIds.value = []
  query.page = 1
  hasMore.value = true
  items.value = []
  fetchList()
}

function citeSelected() {
  if (!selectedIds.value.length) return message.warning('请先选择热点')
  draftVisible.value = true
}

function openCreatedArticle(result: { articleId: string }) {
  selectedIds.value = []
  window.open(`/workbench/${result.articleId}`, '_blank')
}

function setupObserver() {
  if (!sentinel.value) return
  observer = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting && hasMore.value && !loading.value) {
        query.page += 1
        fetchList(true)
      }
    },
    { rootMargin: '200px' },
  )
  observer.observe(sentinel.value)
}

// 加载启用的信源列表
async function loadEnabledSources() {
  try {
    const res = await sourceApi.list({ page: 1, pageSize: 100, status: 'active' })
    enabledSources.value = (res.data as { items: SourceConfig[] }).items
  } catch (e) {
    console.error('加载信源列表失败:', e)
  }
}

// 选择渠道标签并触发搜索
function selectSource(value: string | null) {
  sourceFilter.value = value
  search()
}

// 切换排序并触发搜索
function selectSort(value: string) {
  query.sort = value
  search()
}

onMounted(() => {
  fetchList()
  loadEnabledSources()
  setupObserver()
})

onUnmounted(() => {
  observer?.disconnect()
})
</script>

<template>
  <MainLayout>
    <div class="page-top">
    <!-- Figma 模块栏 -->
    <div class="module-bar">
      <div class="module-bar-row">
        <div class="module-bar-title">
          <span class="module-index">01</span>
          <div class="module-bar-text">
            <h1>热点雷达</h1>
            <p class="module-bar-desc">搜索与发现文章类热点，选择后带入创作</p>
          </div>
        </div>
        <div class="module-bar-actions">
          <n-popconfirm
            positive-text="清理"
            negative-text="取消"
            @positive-click="cleanupContentless"
          >
            <template #trigger>
              <n-button size="small" class="btn-outline" :loading="cleaning">清理无正文</n-button>
            </template>
            删除无正文且未被素材引用的热点？
          </n-popconfirm>
          <n-button type="primary" size="small" :loading="collecting" @click="collect">采集热点</n-button>
          <n-button size="small" type="primary" :disabled="!selectedIds.length" @click="convertSelected">转为素材</n-button>
          <n-button size="small" type="primary" :disabled="!selectedIds.length" @click="citeSelected">AI 起稿</n-button>
        </div>
      </div>
      <div class="searchbar">
        <n-input v-model:value="query.keyword" placeholder="搜索标题 / 摘要 / 关键词" clearable class="search-input" @keydown.enter="search" />
        <view-toggle v-model:model-value="viewMode" />

        <!-- 渠道筛选标签 -->
        <div class="source-filters">
          <n-tag
            v-for="sf in sourceFilters"
            :key="sf.value ?? 'all'"
            :type="sourceFilter === sf.value ? 'primary' : 'default'"
            :checked="sourceFilter === sf.value"
            @click="selectSource(sf.value)"
            checkable
            size="small"
            class="source-tag"
          >
            {{ sf.label }}
          </n-tag>
        </div>

        <span class="selected-count">已选择 {{ selectedIds.length }} 个热点</span>
        <n-button class="btn-outline" size="small" @click="search">搜索</n-button>
      </div>
      <div class="filter-tabs" style="margin-top: 10px">
        <button :class="['filter-tab', { active: query.sort === 'heat_desc' }]" @click="selectSort('heat_desc')">热度优先</button>
        <button :class="['filter-tab', { active: query.sort === 'latest' }]" @click="selectSort('latest')">最新优先</button>
      </div>
    </div>
    </div>

    <div class="page-scroll">
    <n-spin :show="loading">
      <n-empty v-if="!items.length && !loading" description="暂无热点，请调整搜索条件" />
      <div v-else :class="['hotspot-grid', viewMode === 'list' ? 'is-list' : '']">
        <article
          v-for="item in items"
          :key="item.id"
          :class="['record-card', { 'is-selected': selectedIds.includes(item.id) }]"
          @click="toggleSelected(item.id)"
        >
          <!-- 网格模式：封面主导，标题/热度/关键字浮在封面上 -->
          <template v-if="viewMode === 'grid'">
            <div class="cover-media grid-cover">
              <img
                v-if="item.coverImage"
                :src="item.coverImage"
                :alt="item.title"
                loading="lazy"
                referrerpolicy="no-referrer"
                class="cover-img"
              >
              <div v-else class="cover-placeholder">
                <span class="placeholder-badge">{{ (item.sourceName || '热点').slice(0, 2) }}</span>
              </div>
              <span v-if="selectedIds.includes(item.id)" class="check-badge">✓</span>
              <div v-if="item.summary" class="cover-summary">
                <span class="summary-label">摘要</span>
                <p>{{ item.summary }}</p>
              </div>
              <div class="cover-overlay">
                <div class="overlay-tags">
                  <n-tag v-if="item.heatScore != null" size="tiny" :type="item.heatScore >= 80 ? 'error' : 'warning'">
                    热度 {{ item.heatScore }}
                  </n-tag>
                  <n-tag v-if="item.materialId" size="tiny" type="success">已转素材</n-tag>
                </div>
                <strong
                  class="cover-title"
                  :title="item.title"
                  @click.stop="openDetail(item)"
                >{{ item.title }}</strong>
              </div>
            </div>
            <div class="cover-meta">
              <span class="meta-source">{{ item.sourceName || '未知' }}</span>
              <span v-if="item.collectedAt">{{ item.collectedAt.slice(0, 10) }}</span>
              <a
                v-if="item.sourceUrl"
                :href="item.sourceUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="record-link"
                title="打开原文"
                @click.stop
              >原文 ↗</a>
            </div>
            <div v-if="item.keywords?.length" class="keyword-row grid-keywords">
              <span v-for="k in visibleKeywords(item)" :key="k" class="kw-chip">{{ k }}</span>
              <span v-if="hiddenKeywordCount(item)" class="kw-chip is-muted">+{{ hiddenKeywordCount(item) }}</span>
            </div>
          </template>

          <!-- 列表模式：横向布局，封面在左，信息在右 -->
          <template v-else>
            <div class="cover-media list-cover">
              <img
                v-if="item.coverImage"
                :src="item.coverImage"
                :alt="item.title"
                loading="lazy"
                referrerpolicy="no-referrer"
                class="cover-img"
              >
              <div v-else class="cover-placeholder">
                <span class="placeholder-badge">{{ (item.sourceName || '热点').slice(0, 2) }}</span>
              </div>
              <span v-if="selectedIds.includes(item.id)" class="check-badge">✓</span>
              <div v-if="item.summary" class="cover-summary">
                <span class="summary-label">摘要</span>
                <p>{{ item.summary }}</p>
              </div>
            </div>
            <div class="list-body">
              <div class="record-top">
                <div class="record-title" @click.stop="openDetail(item)">
                  <strong>{{ item.title }}</strong>
                </div>
                <div class="list-tags">
                  <n-tag v-if="item.heatScore != null" size="tiny" :type="item.heatScore >= 80 ? 'error' : 'warning'">
                    热度 {{ item.heatScore }}
                  </n-tag>
                  <n-tag v-if="item.materialId" size="tiny" type="success">已转素材</n-tag>
                </div>
              </div>
              <div v-if="item.keywords?.length" class="keyword-row">
                <span v-for="k in visibleKeywords(item)" :key="k" class="kw-chip">{{ k }}</span>
                <span v-if="hiddenKeywordCount(item)" class="kw-chip is-muted">+{{ hiddenKeywordCount(item) }}</span>
              </div>
              <div class="record-meta">
                <span class="meta-source">来源：{{ item.sourceName || '未知' }}</span>
                <span v-if="item.collectedAt">{{ item.collectedAt.slice(0, 10) }}</span>
                <a
                  v-if="item.sourceUrl"
                  :href="item.sourceUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="record-link"
                  title="打开原文"
                  @click.stop
                >原文 ↗</a>
              </div>
            </div>
          </template>
        </article>
      </div>
    </n-spin>

    <!-- 无限滚动哨兵 -->
    <div ref="sentinel" class="scroll-sentinel">
      <n-spin v-if="hasMore && items.length" size="small" />
      <span v-else-if="items.length" class="sentinel-text">已加载全部 {{ total }} 条</span>
    </div>
    </div>

    <n-modal
      v-model:show="detailVisible"
      :mask-closable="true"
      class="hotspot-dialog-root"
      style="width: min(760px, 94vw)"
    >
      <div v-if="detail" class="hotspot-dialog">
        <header class="dialog-head">
          <h2 class="dialog-title">{{ detail.title }}</h2>
          <button class="dialog-close" title="关闭" @click="detailVisible = false">&times;</button>
        </header>

        <div class="dialog-body">
          <!-- 封面横幅：有封面展示宽幅图，无封面用品牌渐变 -->
          <div class="dialog-cover">
            <img
              v-if="detail.coverImage"
              :src="detail.coverImage"
              :alt="detail.title"
              referrerpolicy="no-referrer"
              class="dialog-cover-img"
            >
            <div v-else class="dialog-cover-placeholder">
              <span class="placeholder-badge">{{ (detail.sourceName || '热点').slice(0, 2) }}</span>
            </div>
          </div>

          <div class="detail-head">
            <div class="record-meta">
              <span v-if="detail.sourceName">来源：{{ detail.sourceName }}</span>
              <span v-if="detail.collectedAt">采集：{{ detail.collectedAt.slice(0, 10) }}</span>
              <n-tag v-if="detail.heatScore != null" size="tiny" :type="detail.heatScore >= 80 ? 'error' : 'warning'">热度 {{ detail.heatScore }}</n-tag>
              <n-tag v-if="detail.materialId" size="tiny" type="success">已转素材</n-tag>
            </div>
            <p v-if="detail.summary" class="detail-summary">{{ detail.summary }}</p>
            <div v-if="detail.keywords?.length" class="keyword-row">
              <n-tag v-for="k in detail.keywords" :key="k" size="tiny" bordered>{{ k }}</n-tag>
            </div>
          </div>

          <div v-if="bodyHtml" class="article-body" v-html="bodyHtml"></div>
          <p v-else class="no-body">暂无正文内容</p>
        </div>

        <footer class="dialog-foot">
          <n-button
            v-if="detail.sourceUrl"
            tag="a"
            :href="detail.sourceUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-outline"
            size="small"
          >查看原文</n-button>
          <n-button
            class="btn-outline"
            size="small"
            :loading="enriching"
            :disabled="Boolean(detail.summary && (detail.keywords?.length ?? 0) >= 2)"
            @click="enrich"
          >AI 补全摘要/标签</n-button>
          <n-button size="small" type="primary" @click="detailVisible = false">关闭</n-button>
        </footer>
      </div>
    </n-modal>

    <AiDraftModal
      v-model:show="draftVisible"
      :hotspot-ids="selectedIds"
      :source-label="`已选 ${selectedIds.length} 个热点`"
      @created="openCreatedArticle"
    />
  </MainLayout>
</template>

<style scoped>
/* ============================================
   模块栏 — Figma: 78% 毛玻璃 + 集成搜索栏
   ============================================ */
.module-bar {
  margin-bottom: 16px;
  padding: 15.8px;
  background: var(--vs-glass-78);
  backdrop-filter: var(--vs-glass-blur);
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  box-shadow: var(--vs-shadow-sm);
}

.module-bar-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}

.module-bar-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.module-index {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--vs-primary);
  border-radius: var(--vs-radius);
  font-family: ui-monospace, monospace;
  font-weight: 700;
  font-size: 12px;
  color: #fff;
  flex-shrink: 0;
}

.module-bar-text h1 {
  font-size: 19px;
  font-weight: 700;
  color: var(--vs-text);
  line-height: 1.2;
}

.module-bar-desc {
  margin-top: 3px;
  font-size: 12px;
  font-weight: 400;
  color: var(--vs-text-secondary);
}

.module-bar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.searchbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.search-input {
  flex: 1;
  min-width: 220px;
}

.source-filters {
  display: flex;
  align-items: center;
  gap: 8px;
}

.source-tag {
  cursor: pointer;
  transition: all 0.2s;
}

.source-tag:hover {
  transform: translateY(-1px);
}

.selected-count {
  font-size: 13px;
  color: var(--vs-text-secondary);
  white-space: nowrap;
}

/* ============================================
   卡片网格
   ============================================ */
.hotspot-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
  margin-bottom: 16px;
}

.hotspot-grid.is-list {
  grid-template-columns: 1fr;
}

/* ============================================
   热点卡片
   ============================================ */
.record-card {
  background: var(--vs-surface);
  border: 1px solid var(--vs-border-card);
  border-radius: calc(var(--vs-radius) + 2px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s;
}

.record-card:hover {
  transform: translateY(-1px);
  box-shadow: var(--vs-shadow-sm);
}

.record-card.is-selected {
  border-color: var(--vs-primary);
  box-shadow: 0 0 0 1px var(--vs-primary);
}

/* 封面容器：网格模式下占主导（3:4 竖版），列表模式为左侧栏 */
.cover-media {
  position: relative;
  overflow: hidden;
  flex-shrink: 0;
}

.grid-cover {
  aspect-ratio: 4 / 3;
}

.cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    radial-gradient(circle at 75% 20%, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0) 45%),
    linear-gradient(135deg, #8ba58f 0%, #a3b9a6 40%, #7d967f 100%);
}

.placeholder-badge {
  font-family: ui-monospace, monospace;
  font-weight: 700;
  font-size: 18px;
  letter-spacing: 2px;
  color: rgba(255, 255, 255, 0.92);
  background: rgba(255, 255, 255, 0.18);
  padding: 5px 12px;
  border-radius: 8px;
}

/* 选中徽标：封面右上角 */
.check-badge {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 3;
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--vs-primary);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
  pointer-events: none;
}

/* 封面浮层：底部渐变，叠标题 / 热度 / 关键字。
   不设 z-index（absolute + auto 不创建层叠上下文），
   使内部 .cover-title 的 z-index 5 能与摘要层（z-index 4）直接比较，hover 时标题浮于摘要上方 */
.cover-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px;
  background: linear-gradient(
    to top,
    rgba(0, 0, 0, 0.78) 0%,
    rgba(0, 0, 0, 0.38) 48%,
    rgba(0, 0, 0, 0) 76%
  );
  pointer-events: none;
  transition: opacity 0.18s ease;
}

.cover-summary {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 8px;
  padding: 14px;
  color: #fff;
  background:
    linear-gradient(to top, rgba(20, 28, 22, 0.92) 0%, rgba(20, 28, 22, 0.76) 56%, rgba(20, 28, 22, 0.32) 100%),
    radial-gradient(circle at 20% 12%, rgba(255, 255, 255, 0.16), transparent 34%);
  opacity: 0;
  transform: translateY(8px);
  transition: opacity 0.18s ease, transform 0.18s ease;
  pointer-events: none;
}

.record-card:hover .cover-summary {
  opacity: 1;
  transform: translateY(0);
}

/* 网格模式：hover 时摘要层全卡遮罩（inset:0 铺满），摘要内容从顶部排布；
   标题 z-index 5 浮于遮罩（z-index 4）之上，标题与摘要同处遮罩层内、标题始终可点 */
.grid-cover .cover-summary {
  justify-content: flex-start;
  padding-bottom: 96px;
  overflow: hidden;
}

.summary-label {
  align-self: flex-start;
  padding: 2px 8px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  color: rgba(255, 255, 255, 0.88);
  font-size: 11px;
  line-height: 1.5;
}

.cover-summary p {
  margin: 0;
  color: rgba(255, 255, 255, 0.94);
  font-size: 13px;
  line-height: 1.68;
  letter-spacing: 0.01em;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.36);
  display: -webkit-box;
  -webkit-line-clamp: 5;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.overlay-tags {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  max-height: 24px;
  overflow: hidden;
}

.cover-title {
  position: relative;
  z-index: 5; /* 浮于摘要层之上，hover 摘要显示时标题仍可见可点 */
  font-size: 15px;
  font-weight: 700;
  line-height: 1.42;
  color: #fff;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  cursor: pointer;
  pointer-events: auto;
}

.cover-title:hover {
  text-decoration: underline;
}

.kw-chip {
  font-size: 11px;
  line-height: 1.5;
  color: var(--vs-primary);
  background: var(--vs-primary-soft);
  border: 1px solid rgba(48, 77, 55, 0.12);
  border-radius: 999px;
  padding: 2px 8px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kw-chip.is-muted {
  color: var(--vs-text-secondary);
  background: #f5f1e8;
}

/* 封面下方元信息 */
.cover-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--vs-text-secondary);
  padding: 10px 14px 0;
  flex-wrap: wrap;
}

.cover-meta > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta-source {
  font-weight: 600;
  color: var(--vs-text);
}

.grid-keywords {
  padding: 8px 14px 0;
}

/* ============================================
   列表模式：横向布局
   ============================================ */
.hotspot-grid.is-list .record-card {
  flex-direction: row;
}

.list-cover {
  width: 180px;
  min-height: 132px;
  aspect-ratio: auto;
  align-self: stretch;
}

.list-cover .cover-img,
.list-cover .cover-placeholder {
  height: 100%;
}

.list-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
}

.record-top {
  display: flex;
  gap: 14px;
  align-items: flex-start;
}

.record-title {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}

.record-title strong {
  font-size: 16px;
  font-weight: 700;
  color: var(--vs-text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.record-title:hover strong {
  color: var(--vs-primary);
}

.list-tags {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
  flex-wrap: wrap;
  justify-content: flex-end;
  max-width: 132px;
}

.record-desc {
  font-size: 13px;
  line-height: 1.7;
  color: var(--vs-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.list-cover .cover-summary {
  padding: 12px;
}

.list-cover .cover-summary p {
  -webkit-line-clamp: 4;
}

.record-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--vs-text-secondary);
  flex-wrap: wrap;
  margin-top: auto;
  padding-top: 4px;
}

.record-link {
  color: var(--vs-primary);
  text-decoration: none;
  cursor: pointer;
  white-space: nowrap;
}

.record-link:hover {
  text-decoration: underline;
}

.keyword-row {
  display: flex;
  gap: 6px;
  flex-wrap: nowrap;
  min-width: 0;
  overflow: hidden;
}

.keyword-row .kw-chip {
  flex: 0 1 auto;
}

.keyword-row .kw-chip.is-muted {
  flex: 0 0 auto;
}

@media (max-width: 900px) {
  .hotspot-grid {
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  }

  .hotspot-grid.is-list .record-card {
    flex-direction: column;
  }

  .list-cover {
    width: 100%;
    aspect-ratio: 16 / 9;
  }
}

/* ============================================
   无限滚动哨兵
   ============================================ */
.scroll-sentinel {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 16px 0;
}

.sentinel-text {
  font-size: 12px;
  color: var(--vs-text-secondary);
}

/* ============================================
   详情弹窗 — 自适应宽高 + 内容区滚动
   ============================================ */
.hotspot-dialog {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: calc(100vh - 120px);
  background: var(--vs-surface);
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  box-shadow: var(--vs-shadow-lg);
  overflow: hidden;
}

.dialog-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px 12px;
  flex-shrink: 0;
}

.dialog-title {
  font-size: 18px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--vs-text);
  margin: 0;
}

.dialog-close {
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border: 1px solid var(--vs-border);
  border-radius: 50%;
  background: #fff;
  color: var(--vs-text-secondary);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  transition: all 0.15s;
}

.dialog-close:hover {
  border-color: var(--vs-primary);
  color: var(--vs-primary);
}

/* 内容区：flex:1 + min-height:0 + overflow 使超出部分滚动 */
.dialog-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 20px 16px;
}

.dialog-cover {
  height: 200px;
  border-radius: 6px;
  overflow: hidden;
  margin-bottom: 16px;
  background: var(--vs-primary);
}

.dialog-cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.dialog-cover-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    radial-gradient(circle at 75% 20%, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0) 45%),
    linear-gradient(135deg, #8ba58f 0%, #a3b9a6 40%, #7d967f 100%);
}

.detail-head {
  margin-bottom: 16px;
}

.detail-head .record-meta {
  margin-top: 0;
  padding-top: 0;
}

.detail-summary {
  font-size: 14px;
  line-height: 1.65;
  color: var(--vs-text-secondary);
  margin: 10px 0 8px;
  background: var(--vs-bg);
  border-left: 3px solid var(--vs-border);
  padding: 8px 12px;
  border-radius: 0 4px 4px 0;
}

.no-body {
  color: var(--vs-text-secondary);
  font-size: 13px;
  padding: 24px 0;
  text-align: center;
}

/* 正文排版：v-html 注入内容需 :deep 使 scoped 样式生效 */
.article-body {
  font-size: 15px;
  line-height: 1.75;
  color: var(--vs-text);
  overflow-wrap: break-word;
}

.article-body :deep(p) {
  margin: 0 0 12px;
}

.article-body :deep(h1),
.article-body :deep(h2),
.article-body :deep(h3),
.article-body :deep(h4),
.article-body :deep(h5),
.article-body :deep(h6) {
  margin: 22px 0 10px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--vs-text);
}

.article-body :deep(h1) { font-size: 22px; }
.article-body :deep(h2) { font-size: 19px; }
.article-body :deep(h3) { font-size: 17px; }
.article-body :deep(h4),
.article-body :deep(h5),
.article-body :deep(h6) { font-size: 15px; }

.article-body :deep(img) {
  max-width: 100%;
  height: auto;
  border-radius: 6px;
  display: block;
  margin: 12px auto;
}

.article-body :deep(pre) {
  background: #f6f4ee;
  border: 1px solid var(--vs-border);
  border-radius: 6px;
  padding: 12px;
  overflow-x: auto;
  font-size: 13px;
  line-height: 1.6;
  margin: 0 0 12px;
}

.article-body :deep(code) {
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace;
}

.article-body :deep(:not(pre) > code) {
  background: #f3f1ea;
  border-radius: 4px;
  padding: 1px 5px;
  font-size: 0.92em;
  color: #b3541e;
}

.article-body :deep(blockquote) {
  margin: 0 0 12px;
  padding: 4px 14px;
  border-left: 3px solid var(--vs-primary);
  background: var(--vs-primary-soft);
  border-radius: 0 4px 4px 0;
  color: var(--vs-text-secondary);
}

.article-body :deep(ul),
.article-body :deep(ol) {
  margin: 0 0 12px;
  padding-left: 22px;
}

.article-body :deep(li) {
  margin: 4px 0;
}

.article-body :deep(a) {
  color: var(--vs-primary);
  text-decoration: none;
}

.article-body :deep(a:hover) {
  text-decoration: underline;
}

.article-body :deep(hr) {
  border: none;
  border-top: 1px solid var(--vs-border);
  margin: 16px 0;
}

.article-body :deep(table) {
  border-collapse: collapse;
  margin: 12px 0;
  width: 100%;
  font-size: 14px;
}

.article-body :deep(th),
.article-body :deep(td) {
  border: 1px solid var(--vs-border);
  padding: 6px 10px;
  text-align: left;
}

.article-body :deep(th) {
  background: #f3f1ea;
  font-weight: 600;
}

.article-body :deep(figure) {
  margin: 12px 0;
}

.article-body :deep(figcaption) {
  font-size: 12px;
  color: var(--vs-text-secondary);
  text-align: center;
  margin-top: 4px;
}

.dialog-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 20px;
  border-top: 1px solid var(--vs-border-card);
  background: var(--vs-bg);
  flex-shrink: 0;
}

:deep(.btn-outline.n-button) { background: #fff; border: 1px solid var(--vs-border); color: var(--vs-text); border-radius: var(--vs-radius); }
:deep(.btn-outline.n-button:hover) { border-color: var(--vs-primary); color: var(--vs-primary); }
</style>
