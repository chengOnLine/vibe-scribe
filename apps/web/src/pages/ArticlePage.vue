<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useMessage } from 'naive-ui'
import {
  NButton,
  NCard,
  NEmpty,
  NImage,
  NInput,
  NPopconfirm,
  NSelect,
  NSpace,
  NSpin,
  NTag,
} from 'naive-ui'
import MainLayout from '@/layouts/MainLayout.vue'
import ModuleHeader from '@/components/common/ModuleHeader.vue'
import ViewToggle from '@/components/common/ViewToggle.vue'
import StatusBadge from '@/components/common/StatusBadge.vue'
import PaginationBar from '@/components/common/PaginationBar.vue'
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
  window.location.href = `/workbench/${article.id}`
}

function openWorkbench(id: string) {
  window.location.href = `/workbench/${id}`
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
    <ModuleHeader index="01" title="文章管理" description="统一管理灵感、待起稿、草稿、已完成、已归档文章">
      <template #actions>
        <n-button type="primary" @click="createArticle">新建文章</n-button>
      </template>
    </ModuleHeader>

    <n-space class="toolbar" align="center" :wrap="true">
      <n-input v-model:value="query.keyword" placeholder="搜索标题 / 摘要 / 正文" clearable style="width: 240px" @keydown.enter="search" />
      <n-select
        v-model:value="query.status"
        :options="[
          { label: '全部状态', value: undefined },
          ...Object.entries(ARTICLE_STATUS_LABELS).map(([value, label]) => ({ label, value })),
        ]"
        style="width: 130px"
        @update:value="search"
      />
      <view-toggle v-model:model-value="viewMode" />
      <n-button size="small" @click="search">搜索</n-button>
    </n-space>

    <n-spin :show="loading">
      <n-empty v-if="!items.length && !loading" description="暂无文章" />
      <div v-else :class="['article-grid', viewMode === 'list' ? 'is-list' : '']">
        <n-card v-for="item in items" :key="item.id" size="small" class="article-card" @click="openWorkbench(item.id)">
          <div v-if="item.coverImages?.length" class="cover-row">
            <n-image v-for="img in item.coverImages.slice(0, 1)" :key="img.id" :src="img.url" height="80" object-fit="cover" width="100%" class="cover" />
          </div>
          <div class="card-title">
            <span>{{ item.title || item.topic || item.angle || '（未命名）' }}</span>
          </div>
          <p v-if="item.summary" class="card-desc">{{ item.summary }}</p>
          <div class="card-meta">
            <status-badge :status="item.status" />
            <span v-if="item.referencedMaterialCount">引用 {{ item.referencedMaterialCount }} 素材</span>
            <span>{{ item.updatedAt.slice(0, 10) }}</span>
          </div>
          <div v-if="item.tags?.length" class="keyword-row">
            <n-tag v-for="t in item.tags.slice(0, 4)" :key="t" size="tiny" bordered>{{ t }}</n-tag>
          </div>
          <div class="card-actions" @click.stop>
            <n-button size="tiny" quaternary type="primary" @click="openWorkbench(item.id)">打开</n-button>
            <n-button v-if="item.status !== 'archived'" size="tiny" quaternary @click="archive(item)">归档</n-button>
            <n-button v-else size="tiny" quaternary @click="restore(item)">恢复</n-button>
            <n-popconfirm @positive-click="removeItem(item)">
              <template #trigger>
                <n-button size="tiny" quaternary type="error">删除</n-button>
              </template>
              删除前请确认，删除后不可恢复？
            </n-popconfirm>
          </div>
        </n-card>
      </div>
    </n-spin>

    <pagination-bar :page="query.page" :page-size="query.pageSize" :total="total" @update:page="(p: number) => { query.page = p; fetchList() }" />
  </MainLayout>
</template>

<style scoped>
.toolbar { margin-bottom: 16px; }
.article-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
.article-grid.is-list { grid-template-columns: 1fr; }
.cover-row { margin-bottom: 8px; }
.cover { border-radius: 4px; }
.card-title { font-weight: 600; margin-bottom: 6px; cursor: pointer; }
.card-desc { font-size: 12px; color: var(--vs-text-secondary); margin-bottom: 6px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.card-meta { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--vs-text-secondary); }
.keyword-row { display: flex; gap: 4px; margin-top: 8px; flex-wrap: wrap; }
.card-actions { display: flex; justify-content: flex-end; gap: 4px; margin-top: 12px; }
</style>
