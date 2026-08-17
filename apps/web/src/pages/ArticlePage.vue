<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NEmpty,
  NImage,
  NInput,
  NPopconfirm,
  NSpin,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import PaginationBar from '@/components/common/PaginationBar.vue'
import ViewToggle from '@/components/common/ViewToggle.vue'
import StatusBadge from '@/components/common/StatusBadge.vue'
import { articleApi } from '@/services/article.api'
import type { Article, ArticleStatus } from '@vibe-scribe/shared'
import { ARTICLE_STATUS_LABELS } from '@vibe-scribe/shared'

const message = useMessage()
const items = ref<Article[]>([])
const loading = ref(false)
const total = ref(0)
const viewMode = ref<'grid' | 'list'>('list')
const query = reactive({ page: 1, pageSize: 12, keyword: '', status: undefined as ArticleStatus | undefined })

async function fetchList() {
  loading.value = true
  try {
    const params: Record<string, unknown> = { page: query.page, pageSize: query.pageSize }
    if (query.keyword) params.keyword = query.keyword
    if (query.status) params.status = query.status
    const res = await articleApi.list(params)
    const data = res.data as { items: Article[]; total: number }
    items.value = data.items
    total.value = data.total
  } finally {
    loading.value = false
  }
}

function search() {
  query.page = 1
  fetchList()
}

async function createArticle() {
  const res = await articleApi.create({ topic: '新灵感' })
  const article = res.data as Article
  window.open(`/workbench/${article.id}`, '_blank')
}

function openWorkbench(id: string) {
  window.open(`/workbench/${id}`, '_blank')
}

async function archive(item: Article) {
  await articleApi.archive(item.id)
  message.success('已归档')
  fetchList()
}

async function restore(item: Article) {
  await articleApi.restore(item.id)
  message.success('已恢复')
  fetchList()
}

async function removeItem(item: Article) {
  try {
    await articleApi.remove(item.id)
    if (items.value.length === 1 && query.page > 1) query.page -= 1
    message.success('已删除')
    fetchList()
  } catch (e) {
    message.error((e as Error).message)
  }
}

onMounted(fetchList)
</script>

<template>
  <MainLayout>
    <div class="page-top">
      <ModuleHeader index="01" title="文章管理" description="统一管理灵感、待起稿、草稿、已完成、已归档文章">
        <template #actions>
          <n-button type="primary" @click="createArticle">新建文章</n-button>
        </template>
      </ModuleHeader>

      <div class="toolbar">
        <div class="toolbar-row">
          <n-input v-model:value="query.keyword" placeholder="搜索标题 / 摘要 / 正文" clearable style="width: 240px" @keydown.enter="search" />
          <view-toggle v-model:model-value="viewMode" />
          <n-button size="small" @click="search">搜索</n-button>
        </div>
        <div class="status-tabs">
          <button
            :class="['status-tab', { active: query.status === undefined }]"
            @click="query.status = undefined; search()"
          >全部</button>
          <button
            v-for="(label, value) in ARTICLE_STATUS_LABELS"
            :key="value"
            :class="['status-tab', { active: query.status === value }]"
            @click="query.status = value as ArticleStatus; search()"
          >{{ label }}</button>
        </div>
      </div>
    </div>

    <div class="page-scroll">
    <n-spin :show="loading">
      <n-empty v-if="!items.length && !loading" description="暂无文章" />
      <div v-else :class="['article-grid', viewMode === 'list' ? 'is-list' : '']">
        <article v-for="item in items" :key="item.id" class="record-card" @click="openWorkbench(item.id)">
          <!-- 封面区（网格模式占卡片大部分空间；列表模式为左侧缩略图） -->
          <div class="card-cover">
            <n-image
              v-if="item.coverImages?.length"
              :src="item.coverImages[0].url"
              object-fit="cover"
              class="cover-img"
              preview-disabled
              :img-props="{ referrerpolicy: 'no-referrer' }"
            />
            <div v-else class="cover-placeholder" />
            <div class="cover-gradient" />
            <div class="cover-content">
              <strong class="cover-title">{{ item.title || item.topic || item.angle || '（未命名）' }}</strong>
              <div v-if="item.tags?.length" class="cover-tags">
                <span v-for="t in item.tags.slice(0, 3)" :key="t" class="cover-tag">{{ t }}</span>
              </div>
            </div>
            <div v-if="item.summary" class="cover-summary">
              <span class="summary-label">摘要</span>
              <p>{{ item.summary }}</p>
            </div>
          </div>

          <!-- 正文区：网格模式隐藏标题（封面覆盖层已展示）；列表模式完整展示 -->
          <div class="card-body">
            <strong class="card-title">{{ item.title || item.topic || item.angle || '（未命名）' }}</strong>
            <p v-if="viewMode === 'list' && item.summary" class="record-desc">{{ item.summary }}</p>

            <!-- 底部工具栏（状态 + 信息在左，按钮在右） -->
            <div class="record-toolbar" @click.stop>
              <div class="toolbar-left">
                <status-badge :status="item.status" />
                <span class="toolbar-meta">{{ item.updatedAt.slice(0, 10) }}</span>
                <span v-if="item.referencedMaterialCount" class="toolbar-meta">引用 {{ item.referencedMaterialCount }} 素材</span>
              </div>
              <div class="toolbar-right">
                <n-button class="btn-outline" size="small" @click="openWorkbench(item.id)">打开</n-button>
                <n-button v-if="item.status !== 'archived'" class="btn-outline" size="small" @click="archive(item)">归档</n-button>
                <n-button v-else class="btn-outline" size="small" @click="restore(item)">恢复</n-button>
                <n-popconfirm @positive-click="removeItem(item)">
                  <template #trigger>
                    <n-button class="btn-danger" size="small">删除</n-button>
                  </template>
                  删除前请确认，删除后不可恢复？
                </n-popconfirm>
              </div>
            </div>
          </div>
        </article>
      </div>
    </n-spin>

    <pagination-bar
      :page="query.page"
      :page-size="query.pageSize"
      :total="total"
      @update:page="(p: number) => { query.page = p; fetchList() }"
      @update:page-size="(s: number) => { query.pageSize = s; query.page = 1; fetchList() }"
    />
    </div>
  </MainLayout>
</template>

<style scoped>
.toolbar { margin-bottom: 16px; }
.toolbar-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }

/* 状态标签切换 */
.status-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
.status-tab {
  display: inline-flex; align-items: center; height: 28px; padding: 0 12px;
  border: 1px solid var(--vs-border); border-radius: 999px;
  background: #fff; color: var(--vs-text-secondary); font-size: 12px; cursor: pointer;
  transition: all 0.15s;
}
.status-tab:hover { border-color: var(--vs-primary); color: var(--vs-primary); }
.status-tab.active { background: var(--vs-primary); border-color: var(--vs-primary); color: #fff; }

.article-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; margin-bottom: 16px; }
.article-grid.is-list { grid-template-columns: 1fr; }

/* — 卡片 — */
.record-card {
  background: var(--vs-surface);
  border: 1px solid var(--vs-border-card);
  border-radius: var(--vs-radius-lg);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  transition: box-shadow 0.2s;
}
.record-card:hover { box-shadow: var(--vs-shadow-md); }

/* — 正文区：网格模式标题由封面覆盖层展示（.card-title 隐藏）；列表模式完整展示 — */
.card-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  padding: 0 14px;
}

.card-body .card-title {
  display: none;
}

/* ============================================
   列表视图：单列行布局，封面缩略在左、正文在右
   ============================================ */
.article-grid.is-list .record-card {
  flex-direction: row;
  align-items: stretch;
}

.article-grid.is-list .card-cover {
  width: 200px;
  height: 120px;
  flex-shrink: 0;
  align-self: center;
}

.article-grid.is-list .cover-gradient,
.article-grid.is-list .cover-content {
  display: none;
}

.article-grid.is-list .cover-summary {
  display: none;
}

.article-grid.is-list .card-body {
  flex: 1;
  min-width: 0;
  padding: 14px 16px;
}

.article-grid.is-list .card-body .card-title {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 16px;
  font-weight: 700;
  color: var(--vs-text);
  line-height: 1.35;
}

.article-grid.is-list .record-desc {
  padding-top: 8px;
}

.article-grid.is-list .record-toolbar {
  padding: 10px 0 0;
}

/* 封面区 */
.card-cover {
  position: relative;
  height: 200px;
  overflow: hidden;
}

.cover-img {
  width: 100%;
  height: 100%;
}

.cover-img :deep(img) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-placeholder {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #8BA58F 0%, #A3B9A6 40%, #7D967F 100%);
  position: relative;
}

.cover-placeholder::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse at 20% 50%, rgba(255,255,255,0.12) 0%, transparent 50%),
    radial-gradient(ellipse at 80% 30%, rgba(255,255,255,0.08) 0%, transparent 40%);
}

/* 底部渐变遮罩 */
.cover-gradient {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 60%;
  background: linear-gradient(transparent, rgba(0,0,0,0.55));
  pointer-events: none;
  transition: opacity 0.18s ease;
}

/* 封面文字区：z-index 5 浮于摘要遮罩层（z-index 4）之上，hover 时标题仍可见 */
.cover-content {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 5;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: opacity 0.18s ease;
  pointer-events: none;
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

.record-card:hover .cover-gradient {
  opacity: 0;
}

/* 网格模式：hover 时摘要层全卡遮罩（inset:0 铺满），摘要内容从顶部排布；
   标题 z-index 5 浮于遮罩（z-index 4）之上，标题与摘要同处遮罩层内 */
.article-grid:not(.is-list) .cover-summary {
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

.cover-title {
  font-size: 17px;
  font-weight: 700;
  color: #fff;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-shadow: 0 1px 4px rgba(0,0,0,0.4);
  line-height: 1.3;
}

.cover-tags {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.cover-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  background: rgba(255,255,255,0.2);
  backdrop-filter: blur(4px);
  border-radius: 999px;
  font-size: 11px;
  color: rgba(255,255,255,0.9);
  white-space: nowrap;
}

/* 摘要（横向内边距由 .card-body 提供） */
.record-desc {
  font-size: 13px;
  line-height: 1.5;
  color: var(--vs-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  padding: 10px 0 0;
}

/* 底部工具栏：左右分布 */
.record-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 0 12px;
  margin-top: auto;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.toolbar-meta {
  font-size: 12px;
  color: var(--vs-text-secondary);
  white-space: nowrap;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

:deep(.btn-outline.n-button) { background: #fff; border: 1px solid var(--vs-border); color: var(--vs-text); border-radius: var(--vs-radius); }
:deep(.btn-outline.n-button:hover) { border-color: var(--vs-primary); color: var(--vs-primary); }
:deep(.btn-danger.n-button) { background: #FFF4DF; border: 1px solid #C59860; color: #815219; border-radius: var(--vs-radius); }
:deep(.btn-danger.n-button:hover) { background: #FFE8C0; }
</style>
