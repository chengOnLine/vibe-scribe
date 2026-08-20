<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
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
import ArticleGroupsSidebar from '@/components/articles/ArticleGroupsSidebar.vue'
import { useArticleGroups } from '@/composables/useArticleGroups'
import { articleApi } from '@/services/article.api'
import type { Article, ArticleGroup, ArticleStatus } from '@vibe-scribe/shared'
import { ARTICLE_STATUS_LABELS } from '@vibe-scribe/shared'

const message = useMessage()
const items = ref<Article[]>([])
const loading = ref(false)
const total = ref(0)
const importLoading = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const viewMode = ref<'grid' | 'list'>('list')
const query = reactive({ page: 1, pageSize: 12, keyword: '', status: undefined as ArticleStatus | undefined, groupId: undefined as string | undefined })

const {
  groups: articleGroups,
  selectedGroupId,
  modalVisible: groupModalVisible,
  editingGroup,
  saving: groupSaving,
  openCreate: openGroupCreate,
  openEdit: openGroupEdit,
  submitGroup,
  removeGroup,
  selectGroup,
} = useArticleGroups()

const groupForm = reactive({ name: '', color: '#4d7c6f' })
const DEFAULT_GROUP_COLOR = '#7d967f'

// 移动文章到分组
const moveModalVisible = ref(false)
const moveTarget = ref<Article | null>(null)
const moveGroupIds = ref<string[]>([])
const moveSaving = ref(false)

// 批量操作
const selectedIds = ref<string[]>([])
const batchMoveVisible = ref(false)
const batchMoveGroupIds = ref<string[]>([])
const batchSaving = ref(false)

const selectedCount = computed(() => selectedIds.value.length)

function toggleSelect(id: string) {
  const index = selectedIds.value.indexOf(id)
  if (index >= 0) {
    selectedIds.value.splice(index, 1)
  } else {
    selectedIds.value.push(id)
  }
}

function toggleSelectAll() {
  const pageIds = items.value.map((item) => item.id)
  const allSelected = pageIds.every((id) => selectedIds.value.includes(id))
  if (allSelected) {
    selectedIds.value = selectedIds.value.filter((id) => !pageIds.includes(id))
  } else {
    selectedIds.value = Array.from(new Set([...selectedIds.value, ...pageIds]))
  }
}

function isSelected(id: string): boolean {
  return selectedIds.value.includes(id)
}

async function batchDelete() {
  if (!selectedIds.value.length) return
  batchSaving.value = true
  try {
    const res = await articleApi.batchDelete(selectedIds.value)
    message.success(`已删除 ${res.data.deleted} 篇文章`)
    selectedIds.value = []
    fetchList()
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    batchSaving.value = false
  }
}

function openBatchMove() {
  batchMoveGroupIds.value = []
  batchMoveVisible.value = true
}

async function submitBatchMove() {
  if (!selectedIds.value.length) return
  batchSaving.value = true
  try {
    await articleApi.batchSetGroups(selectedIds.value, batchMoveGroupIds.value)
    message.success('批量分组已更新')
    batchMoveVisible.value = false
    selectedIds.value = []
    fetchList()
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    batchSaving.value = false
  }
}

function openMoveModal(item: Article) {
  moveTarget.value = item
  moveGroupIds.value = item.groupIds ?? []
  moveModalVisible.value = true
}

async function submitMoveGroups() {
  if (!moveTarget.value) return
  moveSaving.value = true
  try {
    await articleApi.setArticleGroups(moveTarget.value.id, moveGroupIds.value)
    message.success('分组已更新')
    moveModalVisible.value = false
    fetchList()
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    moveSaving.value = false
  }
}

watch(groupModalVisible, (visible) => {
  if (visible) {
    groupForm.name = editingGroup.value?.name ?? ''
    groupForm.color = editingGroup.value?.color ?? '#4d7c6f'
  }
})

function groupNameOf(id: string): string {
  return articleGroups.value.find((g) => g.id === id)?.name ?? id
}

function groupStyleOf(id: string) {
  const color = articleGroups.value.find((g) => g.id === id)?.color ?? DEFAULT_GROUP_COLOR
  return { background: color }
}

function onSelectGroup(id: string | null) {
  selectGroup(id)
  query.groupId = id ?? undefined
  search()
}

async function onSubmitGroup() {
  try {
    await submitGroup({ name: groupForm.name.trim(), color: groupForm.color || undefined })
    message.success(editingGroup.value ? '分组已更新' : '分组已创建')
  } catch (e) {
    message.error((e as Error).message)
  }
}

async function onRemoveGroup(group: ArticleGroup) {
  try {
    await removeGroup(group)
    message.success('分组已删除')
  } catch (e) {
    message.error((e as Error).message)
  }
}

async function fetchList() {
  loading.value = true
  try {
    const params: Record<string, unknown> = { page: query.page, pageSize: query.pageSize }
    if (query.keyword) params.keyword = query.keyword
    if (query.status) params.status = query.status
    if (query.groupId) params.groupId = query.groupId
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

async function onImportFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length) return
  importLoading.value = true
  try {
    const res = await articleApi.importMarkdown(files)
    message.success(`已导入 ${res.data.imported} 篇 Markdown 文章`)
    fetchList()
  } catch (e) {
    message.error((e as Error).message)
  } finally {
    importLoading.value = false
  }
}

onMounted(fetchList)
</script>

<template>
  <MainLayout>
    <div class="page-top">
      <ModuleHeader index="01" title="文章管理" description="统一管理灵感、待起稿、草稿、已完成、已归档文章">
        <template #actions>
          <n-button :loading="importLoading" @click="fileInput?.click()">导入 md</n-button>
          <n-button type="primary" @click="createArticle">新建文章</n-button>
          <input
            ref="fileInput"
            type="file"
            accept=".md,.markdown"
            multiple
            style="display: none"
            @change="onImportFiles"
          />
        </template>
      </ModuleHeader>

      <div class="toolbar">
        <div class="toolbar-row">
          <n-input v-model:value="query.keyword" placeholder="搜索标题 / 摘要 / 正文" clearable style="width: 240px" @keydown.enter="search" />
          <view-toggle v-model:model-value="viewMode" />
          <n-button size="small" @click="search">搜索</n-button>
          <n-button v-if="items.length" size="small" text @click="toggleSelectAll">全选本页</n-button>
        </div>
        <div class="batch-bar" v-if="selectedCount > 0">
          <span class="batch-info">已选 {{ selectedCount }} 篇</span>
          <n-button size="small" class="btn-outline" @click="openBatchMove">移动分组</n-button>
          <n-popconfirm @positive-click="batchDelete">
            <template #trigger>
              <n-button size="small" class="btn-danger" :loading="batchSaving">批量删除</n-button>
            </template>
            确定删除选中的 {{ selectedCount }} 篇文章？删除后不可恢复。
          </n-popconfirm>
          <n-button size="small" text @click="selectedIds = []">取消选择</n-button>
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

    <div class="article-layout">
      <article-groups-sidebar
        :groups="articleGroups"
        :selected-group-id="selectedGroupId"
        @select="onSelectGroup"
        @create="openGroupCreate"
        @edit="openGroupEdit"
        @remove="onRemoveGroup"
      />
      <div class="page-scroll article-content">
    <n-spin :show="loading">
      <n-empty v-if="!items.length && !loading" description="暂无文章" />
      <div v-else :class="['article-grid', viewMode === 'list' ? 'is-list' : '']">
        <article v-for="item in items" :key="item.id" class="record-card" :class="{ 'is-selected': isSelected(item.id) }" @click="openWorkbench(item.id)">
          <div class="card-select" @click.stop>
            <input
              type="checkbox"
              :checked="isSelected(item.id)"
              aria-label="选择文章"
              @change="toggleSelect(item.id)"
            />
          </div>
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

            <div v-if="item.groupIds?.length" class="card-groups">
              <span
                v-for="gid in item.groupIds.slice(0, 3)"
                :key="gid"
                class="group-chip"
                :style="groupStyleOf(gid)"
              >{{ groupNameOf(gid) }}</span>
              <span v-if="item.groupIds.length > 3" class="group-chip">+{{ item.groupIds.length - 3 }}</span>
            </div>

            <!-- 底部工具栏（状态 + 信息在左，按钮在右） -->
            <div class="record-toolbar" @click.stop>
              <div class="toolbar-left">
                <status-badge :status="item.status" />
                <span class="toolbar-meta">{{ item.updatedAt.slice(0, 10) }}</span>
                <span v-if="item.referencedMaterialCount" class="toolbar-meta">引用 {{ item.referencedMaterialCount }} 素材</span>
              </div>
              <div class="toolbar-right">
                <n-button class="btn-outline" size="small" @click="openWorkbench(item.id)">打开</n-button>
                <n-button class="btn-outline" size="small" @click="openMoveModal(item)">移动</n-button>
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
    </div>

    <n-modal v-model:show="groupModalVisible" preset="card" title="编辑分组" style="width: 360px">
      <n-form>
        <n-form-item label="名称">
          <n-input v-model:value="groupForm.name" maxlength="64" placeholder="分组名称" />
        </n-form-item>
        <n-form-item label="颜色">
          <n-color-picker v-model:value="groupForm.color" :show-alpha="false" />
        </n-form-item>
        <n-space justify="end">
          <n-button @click="groupModalVisible = false">取消</n-button>
          <n-button type="primary" :loading="groupSaving" @click="onSubmitGroup">保存</n-button>
        </n-space>
      </n-form>
    </n-modal>

    <n-modal v-model:show="moveModalVisible" preset="card" title="移动到分组" style="width: 380px">
      <p class="move-desc">为「{{ moveTarget?.title || moveTarget?.topic || '未命名' }}」设置所属分组（可多选，取消勾选即移出）</p>
      <n-select
        v-model:value="moveGroupIds"
        multiple
        clearable
        :options="articleGroups.map((g) => ({ label: g.name, value: g.id }))"
        placeholder="选择分组"
      />
      <n-space justify="end" style="margin-top: 16px">
        <n-button @click="moveModalVisible = false">取消</n-button>
        <n-button type="primary" :loading="moveSaving" @click="submitMoveGroups">保存</n-button>
      </n-space>
    </n-modal>

    <n-modal v-model:show="batchMoveVisible" preset="card" title="批量移动分组" style="width: 380px">
      <p class="move-desc">为选中的 {{ selectedCount }} 篇文章设置所属分组（可多选，清空即移出所有分组）</p>
      <n-select
        v-model:value="batchMoveGroupIds"
        multiple
        clearable
        :options="articleGroups.map((g) => ({ label: g.name, value: g.id }))"
        placeholder="选择分组"
      />
      <n-space justify="end" style="margin-top: 16px">
        <n-button @click="batchMoveVisible = false">取消</n-button>
        <n-button type="primary" :loading="batchSaving" @click="submitBatchMove">保存</n-button>
      </n-space>
    </n-modal>
  </MainLayout>
</template>

<style scoped>
.toolbar { margin-bottom: 16px; }
.toolbar-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }

/* — 批量操作条 — */
.batch-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
  padding: 8px 12px;
  border: 1px solid var(--vs-primary);
  border-radius: var(--vs-radius);
  background: color-mix(in srgb, var(--vs-primary) 8%, #fff);
}
.batch-info {
  font-size: 12px;
  font-weight: 600;
  color: var(--vs-primary);
}

/* — 卡片勾选 — */
.card-select {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 3;
}
.card-select input {
  width: 16px;
  height: 16px;
  cursor: pointer;
  accent-color: var(--vs-primary);
}
.record-card.is-selected {
  border-color: var(--vs-primary);
  box-shadow: 0 0 0 1px var(--vs-primary);
}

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

.move-desc {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--vs-text-secondary);
  line-height: 1.6;
}

/* — 分组栏布局：分组栏独立固定，文章列表区独立滚动 — */
.article-layout {
  display: flex;
  gap: 14px;
  align-items: stretch;
  flex: 1;
  min-height: 0;
}
.article-content { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }

/* — 卡片分组 chip — */
.card-groups { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 0 0; }
.group-chip {
  display: inline-flex; align-items: center; height: 20px; padding: 0 8px;
  border-radius: 999px; font-size: 11px; color: #fff; background: #7d967f;
}

@media (max-width: 900px) {
  .article-layout { flex-direction: column; }
  .article-layout .groups-sidebar { width: 100%; }
}

/* — 卡片 — */
.record-card {
  position: relative;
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
