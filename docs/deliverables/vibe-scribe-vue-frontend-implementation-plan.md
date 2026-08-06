# Vibe Scribe · Vue 前端实现方案 v0.1

> 本文档用于指导前端开发落地。范围覆盖首页、热点雷达、素材管理、创作工作台、文章管理、内容策略、风格管理、信源管理、模型管理。发布与数据复盘、独立 AI 创作助手暂不纳入 MVP。

## 1. 前端技术栈

| 类别 | 选型 | 说明 |
| --- | --- | --- |
| 前端框架 | Vue 3 | 使用 Composition API 与 `<script setup>` |
| 类型系统 | TypeScript | 页面、组件、接口、Store 全量类型化 |
| 构建工具 | Vite | 轻量、快速，适合个人产品 MVP |
| 路由 | Vue Router | 单页应用路由管理 |
| 状态管理 | Pinia | 管理列表查询条件、当前文章、引用素材、弹窗状态等 |
| UI 框架 | Naive UI | 表单、弹窗、表格、分页、上传、卡片等组件统一使用 Naive UI |
| 请求层 | Axios 或 Fetch 封装 | 推荐统一封装请求、错误提示、分页参数 |
| 样式 | CSS Variables + scoped CSS | 保留当前原型的纸张感、浅色网格背景、墨绿色主色 |

## 2. 前端目录结构

建议将前端应用放在 `apps/web` 下，后续如需增加后端应用可放在 `apps/api`。

```text
apps/web/
  src/
    main.ts
    App.vue

    app/
      router.ts
      pinia.ts
      naive-ui.ts

    layouts/
      MainLayout.vue

    pages/
      HomePage.vue
      HotspotRadarPage.vue
      MaterialPage.vue
      WorkbenchPage.vue
      ArticlePage.vue
      StrategyPage.vue
      StylePage.vue
      SourcePage.vue
      ModelPage.vue

    components/
      common/
        ModuleHeader.vue
        ViewToggle.vue
        PaginationBar.vue
        TagInput.vue
        StatusBadge.vue
        EmptyState.vue
        DeleteConfirmButton.vue

      hotspot/
        HotspotToolbar.vue
        HotspotCard.vue
        HotspotList.vue
        HotspotDetailModal.vue

      material/
        MaterialToolbar.vue
        MaterialCard.vue
        MaterialList.vue
        MediaPackThumbs.vue
        MaterialEditorModal.vue
        MaterialDetailModal.vue
        MediaPackImagePicker.vue

      workbench/
        ReferencedMaterialPanel.vue
        ArticleEditor.vue
        CoverImagePicker.vue
        CoverImageUploadMenu.vue

      article/
        ArticleToolbar.vue
        ArticleCard.vue
        ArticleList.vue
        ArticleStatusTabs.vue

      config/
        ConfigToolbar.vue
        ConfigRecordCard.vue
        ConfigRecordList.vue
        ConfigEditorModal.vue

    stores/
      dashboard.store.ts
      hotspot.store.ts
      material.store.ts
      article.store.ts
      strategy.store.ts
      style.store.ts
      source.store.ts
      model.store.ts

    services/
      http.ts
      dashboard.api.ts
      hotspot.api.ts
      material.api.ts
      article.api.ts
      workbench.api.ts
      strategy.api.ts
      style.api.ts
      source.api.ts
      model.api.ts
      upload.api.ts
      ai.api.ts

    types/
      common.types.ts
      article.types.ts
      material.types.ts
      hotspot.types.ts
      strategy.types.ts
      style.types.ts
      source.types.ts
      model.types.ts

    utils/
      date.ts
      status.ts
      keyword.ts
      mask.ts
```

## 3. 路由设计

| 路径 | 页面 | 说明 |
| --- | --- | --- |
| `/` | `HomePage` | 首页，展示 AI 根据内容策略和当前热度推荐的创作角度或话题 |
| `/hotspots` | `HotspotRadarPage` | 热点雷达，仅关注文章类热点 |
| `/materials` | `MaterialPage` | 素材管理，管理文章素材和媒体包素材 |
| `/workbench` | `WorkbenchPage` | 创作工作台，新建文章或从素材开始创作 |
| `/workbench/:articleId` | `WorkbenchPage` | 编辑已有文章 |
| `/articles` | `ArticlePage` | 文章管理，通过状态区分灵感、草稿、已完成、已归档等 |
| `/strategies` | `StrategyPage` | 内容策略管理 |
| `/styles` | `StylePage` | 风格管理，用于管控 AI 生成文章质量 |
| `/sources` | `SourcePage` | 信源管理 |
| `/models` | `ModelPage` | 模型管理 |

## 4. Naive UI 组件映射

| 场景 | Naive UI 组件 | 说明 |
| --- | --- | --- |
| 全局布局 | `NLayout`, `NLayoutSider`, `NLayoutContent`, `NMenu` | 左侧导航 + 右侧内容区 |
| 顶部模块说明 | `NCard`, `NSpace`, `NButton`, `NTag` | 统一模块头样式 |
| 搜索与筛选 | `NInput`, `NSelect`, `NButton`, `NSpace` | 搜索区采用上下布局，避免拥挤 |
| 网格/列表切换 | `NButtonGroup`, `NButton` | 封装为 `ViewToggle` |
| 列表展示 | `NDataTable` 或自定义列表 | 文章、风格、信源、模型默认列表视图 |
| 网格展示 | `NGrid`, `NGi`, `NCard` | 热点、素材默认网格视图 |
| 表单 | `NForm`, `NFormItem`, `NInput`, `NSelect`, `NSwitch` | 所有新增/编辑字段必须有 label |
| 弹窗 | `NModal`, `NDrawer` | 新增、编辑、详情、选图均使用弹窗 |
| 上传 | `NUpload`, `NUploadDragger` | 封面图、本地媒体上传 |
| 图片预览 | `NImage`, `NImageGroup` | 媒体包缩略图和详情预览 |
| 分页 | `NPagination` | 文章、素材、风格、信源、模型均分页 |
| 标签 | `NTag`, `NDynamicTags` 或自定义 `TagInput` | 支持多个关键字 / 标签 |
| 删除确认 | `NPopconfirm` | 文章、素材、风格均需删除确认 |
| 消息反馈 | `useMessage`, `useDialog` | 保存、删除、引用、上传后的反馈 |

## 5. 页面与交互规格

### 5.1 首页 `HomePage`

首页用于汇总今日可创作机会，展示 AI 根据内容策略和当前热点推荐的创作角度或话题。

主要区域：

1. 模块头
   - 标题：`首页`
   - 说明：`汇总今日创作机会：AI 根据内容策略和当前热点推荐可写角度或话题。`
   - 操作按钮：
     - `刷新推荐`
     - `管理内容策略`
     - `查看热点雷达`

2. 推荐创作角度
   - 使用轻量元信息行展示，不使用厚重卡片。
   - 每条推荐包含：
     - 推荐角度 / 话题
     - 关联策略
     - 关联热点数量
     - 推荐理由摘要
     - 操作：`去创作`

3. 首页数据来源
   - 内容策略：来自内容策略模块中启用状态的策略。
   - 当前热度：来自热点雷达已采集热点。
   - 推荐角度：由后端 AI 服务基于内容策略和热点生成。

推荐点击 `去创作` 后：

1. 系统创建文章，状态为 `灵感`。
2. 推荐引用的热点自动保存为素材库中的文章素材。
3. 跳转到 `/workbench/:articleId`。
4. 工作台左侧自动带入引用素材。

### 5.2 热点雷达 `HotspotRadarPage`

热点雷达仅关注文章类热点。

布局要求：

1. 模块标题和搜索区域采用上下布局。
2. 去除右侧已选区域，腾出更多空间显示热点。
3. 仅在工具栏展示当前已选择数量，例如：`已选择 3 个热点`。
4. 默认使用网格视图。
5. 支持列表视图 / 网格视图切换。

搜索与筛选：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| 关键词 | 输入框 | 支持按热点标题、摘要、关键词搜索 |
| 信源 | 下拉框 | 可筛选来源信源 |
| 时间范围 | 下拉框 | 今日、近 3 天、近 7 天 |
| 排序 | 下拉框 | 热度优先、最新优先 |

热点卡片交互：

1. 去除 `文章` 标签。
2. 去除 `选择` 按钮。
3. 卡片标题左侧放置勾选框。
4. 点击勾选框选中 / 取消选中热点。
5. 被选中的卡片高亮显示。
6. 点击标题打开热点详情弹窗。
7. 不再提供独立 `详情` 按钮。

热点操作：

| 操作 | 说明 |
| --- | --- |
| 转为素材 | 手动将选中热点保存为素材库文章素材 |
| 引用到工作台 | 选中热点可直接引用到工作台，并自动保存到素材库 |
| 查看详情 | 点击标题打开详情弹窗 |

热点引用到工作台流程：

```mermaid
flowchart LR
  A["勾选热点"] --> B["点击引用到工作台"]
  B --> C["系统将热点保存为文章素材"]
  C --> D["创建或进入工作台文章"]
  D --> E["素材出现在工作台左侧引用区"]
```

详情弹窗字段：

- 标题
- 来源信源
- 来源链接
- 采集时间
- 热度指标
- AI 摘要
- 正文 / 摘要内容
- 关键词
- 操作：`转为素材`、`引用到工作台`

### 5.3 素材管理 `MaterialPage`

素材管理统一管理创作引用过或人工上传的素材。

素材类型：

| 类型 | 说明 |
| --- | --- |
| 文章素材 | 来自热点雷达或人工录入，正文可人工修改 |
| 媒体包 | 合并图片组和视频组，一个媒体包可包含多张图片或多个视频 |

布局要求：

1. 模块标题和搜索区域采用上下布局。
2. 列表只展示素材信息，不允许直接在列表中修改。
3. 新增 / 编辑必须通过弹窗或编辑页完成。
4. 默认网格视图。
5. 支持列表视图 / 网格视图切换。
6. 支持分页。
7. 媒体包卡片必须展示缩略图。
8. 素材卡片必须展示创建时间或采集时间。

搜索与筛选：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| 搜索词 | 输入框 | 支持标题、描述、正文摘要、关键字搜索 |
| 素材类型 | 下拉框 | 全部、文章素材、媒体包 |
| 来源 | 下拉框 | 全部、人工上传、热点雷达 |
| 时间范围 | 下拉框 | 全部、今日、近 7 天、近 30 天 |

文章素材字段：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| 标题 | 是 | 文章素材标题 |
| 描述 | 否 | 人工补充描述 |
| AI 摘要 | 否 | 系统提取或生成 |
| 正文 | 是 | 可人工修改 |
| 我的思考 | 否 | 用户个人观点、切入角度 |
| 关键字 / 标签 | 否 | 支持多个 |
| 来源 | 是 | 人工上传或热点雷达 |
| 采集时间 | 否 | 热点雷达采集时写入 |
| 创建时间 | 是 | 素材创建时间 |

媒体包字段：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| 标题 | 是 | 媒体包名称 |
| 描述 | 否 | 媒体包说明 |
| 关键字 / 标签 | 否 | 支持多个 |
| 媒体文件 | 是 | 新建时至少上传 1 个图片或视频 |
| 来源 | 是 | 人工上传或热点雷达 |
| 创建时间 | 是 | 素材创建时间 |

素材卡片操作：

| 操作 | 展示位置 | 说明 |
| --- | --- | --- |
| 详情 | 下方按钮区 | 打开详情弹窗 |
| 编辑 | 下方按钮区 | 打开编辑弹窗 |
| 引用 | 下方按钮区 | 引用到创作工作台 |
| 删除 | 下方按钮区 | 删除前二次确认 |
| 选图 | 条件展示 | 仅从工作台选择素材库封面图跳转过来时显示 |

`选图` 交互：

1. 用户在创作工作台点击封面图片上传按钮。
2. 选择 `从素材库选择`。
3. 系统跳转到素材管理，并自动筛选 `媒体包`。
4. 媒体包卡片显示 `选图` 按钮。
5. 点击 `选图` 后弹出宫格多选图片弹窗。
6. 用户选择图片，最多返回工作台可容纳的剩余数量。
7. 点击确定后自动跳转回工作台。
8. 被选中的图片成为文章封面图片。

### 5.4 创作工作台 `WorkbenchPage`

创作工作台是内容生产主页面，内容区域优先级最高。

页面布局：

1. 顶部采用与首页一致的模块头样式。
2. 顶部展示文章状态信息。
3. 左侧为素材引用区，占用宽度不宜过大。
4. 右侧为正文编辑区，作为页面主体。
5. 移除生成记录。
6. 移除冗余说明文本。

顶部信息：

| 信息 | 说明 |
| --- | --- |
| 文章状态 | 灵感、草稿、已完成、已归档 |
| 引用素材数量 | 当前文章引用的素材数量 |
| 封面图片数量 | 当前文章封面图数量，最多 6 张 |
| 操作按钮 | `保存为草稿`、`标记已完成` |

左侧素材引用区：

1. 标题：`素材`
2. 按钮：`素材库`
3. 素材以引用列表展示。
4. 不使用勾选。
5. 每个素材提供：
   - 标题
   - 类型
   - 摘要
   - `查看`
   - `移除`
6. 点击素材标题或查看按钮打开素材详情弹窗。

正文编辑区字段顺序：

1. 文章标题
2. 封面图片
3. 正文内容
4. AI 根据素材生成文章按钮
5. 关键字 / 标签

封面图片要求：

1. 字段名称为 `封面图片`。
2. 最多 6 张。
3. 只提供一个 `上传` 按钮。
4. 点击后再选择：
   - 本地上传
   - 从素材库选择
5. 上传或选择后展示缩略图。
6. 支持删除已选封面图。

关键字 / 标签输入：

1. 支持多个关键字。
2. 位于正文下方。
3. 输入后按 `Enter`、逗号或点击 `确定` 生成标签。
4. 生成后的标签展示在输入框内部。
5. 标签可删除。

AI 生成按钮：

1. 文案：`AI 根据素材生成文章`。
2. 放在正文内容下方。
3. 点击后将当前引用素材、文章标题、内容策略、风格配置发送给后端。
4. 生成结果写入正文，可被用户继续手动修改。

状态转换：

```mermaid
stateDiagram-v2
  [*] --> 灵感
  灵感 --> 草稿: 保存为草稿
  灵感 --> 已完成: 标记已完成
  草稿 --> 已完成: 标记已完成
  已完成 --> 草稿: 继续编辑并保存
  灵感 --> 已归档: 归档
  草稿 --> 已归档: 归档
  已完成 --> 已归档: 归档
  已归档 --> 草稿: 恢复编辑
```

### 5.5 文章管理 `ArticlePage`

文章管理替代灵感管理和草稿管理，统一用文章状态区分。

布局要求：

1. 删除右侧详情区域。
2. 点击详情时带入数据进入工作台编辑。
3. 默认列表视图。
4. 支持网格视图 / 列表视图切换。
5. 支持分页。
6. `新建文章` 按钮放在网格切换按钮右侧。

搜索与筛选：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| 搜索词 | 输入框 | 支持文章标题、标签、摘要、正文搜索 |
| 状态 | 下拉框 | 全部、灵感、草稿、已完成、已归档 |
| 时间范围 | 下拉框 | 全部、今日、近 7 天、近 30 天 |

文章操作：

| 操作 | 说明 |
| --- | --- |
| 新建文章 | 创建空文章并进入工作台 |
| 编辑 / 详情 | 跳转到 `/workbench/:articleId` |
| 删除 | 删除前二次确认 |
| 归档 | 状态改为已归档 |
| 恢复 | 已归档文章恢复到草稿 |

### 5.6 内容策略 `StrategyPage`

内容策略用于指导首页推荐与 AI 生成方向。

字段：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| 策略名称 | 是 | 例如：AI 增长内容策略 |
| 所属行业 | 否 | 默认为通用 |
| 策略说明 | 否 | 说明策略适用的内容业务 |
| 目标人群 | 否 | 描述目标读者 |
| 商业目标 | 否 | 描述转化、咨询、服务、课程或社群成交目标 |
| 核心痛点 | 否 | 描述用户痛点 |
| 建议切入角度 | 否 | 如趋势解读、痛点拆解、认知反转、实操方法、案例拆解 |
| 语气与风格 | 否 | 如务实、带结论、强调具体价值、避免过度炫技 |
| 状态 | 是 | 启用、停用 |

页面要求：

1. 默认列表视图。
2. 支持网格视图 / 列表视图切换。
3. 支持分页。
4. 新增 / 编辑通过弹窗完成。
5. 不需要草稿状态。
6. 卡片展示参考信源管理：状态标签、名称、描述、关键字段摘要、操作按钮。

### 5.7 风格管理 `StylePage`

风格管理用于管控 AI 生成文章质量。

字段：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| 名称 | 是 | 风格名称 |
| 描述 | 否 | 风格适用场景 |
| 提示词 | 是 | 约束 AI 写作风格和质量标准 |
| 状态 | 是 | 草稿、启用、停用、归档 |

页面要求：

1. 默认列表视图。
2. 支持网格视图 / 列表视图切换。
3. 支持分页。
4. 新建和编辑需要另起弹窗。
5. 支持删除。
6. 卡片展示参考信源管理：状态标签、名称、描述、提示词摘要、操作按钮。

### 5.8 信源管理 `SourcePage`

信源用于热点雷达检索和素材来源追踪。

字段：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| 信源名称 | 是 | 信源显示名称 |
| 信源状态 | 是 | 启用、停用 |
| 类型 | 是 | 媒体网站、博客 / 专栏、RSS、手动导入等 |
| 地址 | 否 | 站点、RSS 或接口地址 |
| 可信度 | 否 | 高、中、低 |
| 描述 | 否 | 信源说明 |

页面要求：

1. 默认列表视图。
2. 支持网格视图 / 列表视图切换。
3. 支持分页。
4. 新增 / 编辑通过弹窗完成。
5. 不需要草稿状态。
6. 卡片展示：状态标签、名称、描述、类型、可信度、地址、操作按钮。

### 5.9 模型管理 `ModelPage`

模型配置供创作工作台、热点雷达和素材管理调用。

字段：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| 协议 | 是 | 如 openai-compatible |
| 模型名称 | 是 | 用户可读名称 |
| 模型 ID | 是 | 实际调用模型 ID |
| Base URL | 是 | API 基础地址 |
| API Key | 是 | 前端仅输入，不在列表明文展示 |
| 用途 | 否 | 文章生成、改写、摘要、素材提取等 |
| 状态 | 是 | 启用、停用 |
| 描述 | 否 | 模型说明 |

页面要求：

1. 默认列表视图。
2. 支持网格视图 / 列表视图切换。
3. 支持分页。
4. 新增 / 编辑通过弹窗完成。
5. 不需要草稿状态。
6. 所有字段必须显示 label，不能只依赖 placeholder。
7. API Key 不在列表中明文展示，仅显示脱敏结果，如 `sk-d••••-key`。
8. 卡片展示参考信源管理：状态标签、名称、描述、协议、模型 ID、Base URL、用途、操作按钮。

## 6. 状态管理设计

### 6.1 通用状态

所有列表页面建议维护以下通用状态：

```ts
type ViewMode = 'grid' | 'list'

interface PageQuery {
  page: number
  pageSize: number
  keyword?: string
}

interface PageResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}
```

通用规则：

1. 搜索条件变化后，页码重置为第 1 页。
2. 切换状态筛选后，页码重置为第 1 页。
3. 切换列表 / 网格视图不改变搜索条件。
4. 删除最后一页最后一条数据后，如果当前页无数据，自动回退到上一页。

### 6.2 `dashboard.store.ts`

状态：

- `summary`
- `recommendations`
- `loading`

动作：

- `fetchDashboard()`
- `refreshRecommendations()`
- `startWritingFromRecommendation(recommendationId)`

### 6.3 `hotspot.store.ts`

状态：

- `query`
- `viewMode`，默认 `grid`
- `items`
- `selectedIds`
- `detail`
- `detailVisible`
- `loading`

动作：

- `fetchHotspots()`
- `toggleSelected(id)`
- `clearSelected()`
- `openDetail(id)`
- `convertSelectedToMaterials()`
- `citeSelectedToWorkbench(articleId?)`

### 6.4 `material.store.ts`

状态：

- `query`
- `viewMode`，默认 `grid`
- `items`
- `editorVisible`
- `detailVisible`
- `currentMaterial`
- `coverPickingMode`
- `selectedMediaFileIds`

动作：

- `fetchMaterials()`
- `openCreateModal(type)`
- `openEditModal(id)`
- `openDetail(id)`
- `createMaterial(payload)`
- `updateMaterial(id, payload)`
- `deleteMaterial(id)`
- `citeMaterialToWorkbench(materialId, articleId?)`
- `enterCoverPickingMode(articleId)`
- `pickMediaPackImages(materialId, fileIds)`

### 6.5 `article.store.ts`

状态：

- `query`
- `viewMode`，默认 `list`
- `items`
- `currentArticle`
- `referencedMaterials`
- `coverImages`
- `saving`

动作：

- `fetchArticles()`
- `createArticle(payload?)`
- `openArticle(articleId)`
- `saveDraft(articleId, payload)`
- `markCompleted(articleId)`
- `archiveArticle(articleId)`
- `restoreArticle(articleId)`
- `deleteArticle(articleId)`
- `attachMaterial(articleId, materialId)`
- `detachMaterial(articleId, materialId)`
- `attachCoverImages(articleId, fileIds)`
- `removeCoverImage(articleId, fileId)`
- `generateArticleFromMaterials(articleId)`

### 6.6 配置类 Store

内容策略、风格、信源、模型可使用相似结构：

- `strategy.store.ts`
- `style.store.ts`
- `source.store.ts`
- `model.store.ts`

通用状态：

- `query`
- `viewMode`，默认 `list`
- `items`
- `editorVisible`
- `currentRecord`

通用动作：

- `fetchList()`
- `openCreateModal()`
- `openEditModal(id)`
- `create(payload)`
- `update(id, payload)`
- `delete(id)`
- `enable(id)`
- `disable(id)`

## 7. 类型定义建议

### 7.1 文章类型

```ts
export type ArticleStatus = 'inspiration' | 'draft' | 'completed' | 'archived'

export interface Article {
  id: string
  title: string
  body: string
  summary?: string
  keywords: string[]
  status: ArticleStatus
  coverImages: MediaFile[]
  referencedMaterialCount: number
  createdAt: string
  updatedAt: string
}
```

### 7.2 素材类型

```ts
export type MaterialType = 'article' | 'media_pack'
export type MaterialSource = 'manual' | 'hotspot'

export interface Material {
  id: string
  type: MaterialType
  source: MaterialSource
  title: string
  description?: string
  aiSummary?: string
  body?: string
  myThoughts?: string
  keywords: string[]
  mediaFiles: MediaFile[]
  collectedAt?: string
  createdAt: string
  updatedAt: string
}

export interface MediaFile {
  id: string
  kind: 'image' | 'video'
  url: string
  thumbnailUrl?: string
  filename?: string
  mimeType?: string
}
```

### 7.3 热点类型

```ts
export interface Hotspot {
  id: string
  title: string
  summary?: string
  body?: string
  sourceName: string
  sourceUrl?: string
  heatScore?: number
  keywords: string[]
  collectedAt: string
  materialId?: string
}
```

### 7.4 配置类型

```ts
export type EnabledStatus = 'enabled' | 'disabled'

export interface StyleProfile {
  id: string
  name: string
  description?: string
  prompt: string
  status: 'draft' | 'enabled' | 'disabled' | 'archived'
}

export interface SourceConfig {
  id: string
  name: string
  status: EnabledStatus
  type: string
  url?: string
  reliability?: 'high' | 'medium' | 'low'
  description?: string
}

export interface ModelConfig {
  id: string
  protocol: string
  name: string
  modelId: string
  baseUrl: string
  apiKeyMasked?: string
  purpose?: string
  status: EnabledStatus
  description?: string
}
```

## 8. 接口调用约定

### 8.1 响应格式

```ts
interface ApiResponse<T> {
  code: number
  message: string
  data: T
}
```

### 8.2 分页格式

```ts
interface PaginationResponse<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}
```

### 8.3 请求封装

`services/http.ts` 负责：

1. 注入统一 `baseURL`。
2. 统一处理接口错误。
3. 统一处理 loading 不建议放在 http 层，应由页面或 Store 控制。
4. 统一解析 `{ code, message, data }`。
5. 401、403 等鉴权错误暂保留扩展点，MVP 个人使用可不做登录。

## 9. 关键组件规格

### 9.1 `ModuleHeader.vue`

用途：统一所有模块顶部样式。

Props：

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `index` | `string` | 模块序号，如 `00`、`01` |
| `title` | `string` | 模块标题 |
| `description` | `string` | 模块说明，可为空 |
| `meta` | `string[]` | 顶部元信息，如文章状态、引用素材数 |

Slots：

- `actions`：右侧或下方按钮区域。

### 9.2 `TagInput.vue`

用途：关键字 / 标签编辑。

交互：

1. 输入内容后按 `Enter` 生成标签。
2. 输入中文或英文逗号后生成标签。
3. 点击右侧 `确定` 生成当前输入标签。
4. 标签展示在输入框内部。
5. 标签可删除。
6. 自动去重。
7. 空字符串不生成标签。

Props：

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `modelValue` | `string[]` | 标签数组 |
| `placeholder` | `string` | 输入提示 |
| `max` | `number` | 最大标签数量，可选 |

### 9.3 `MediaPackThumbs.vue`

用途：媒体包缩略图展示。

展示规则：

1. 最多展示前 4 个缩略图。
2. 超出数量显示 `+N`。
3. 图片直接展示缩略图。
4. 视频展示封面缩略图，并叠加播放图标。

### 9.4 `MediaPackImagePicker.vue`

用途：从媒体包选择封面图片。

交互：

1. 以宫格形式展示媒体包中的图片。
2. 支持多选。
3. 不展示视频文件。
4. 已选择图片高亮。
5. 确定后返回工作台。

### 9.5 `CoverImageUploadMenu.vue`

用途：工作台封面图片上传入口。

交互：

1. 页面只显示一个 `上传` 按钮。
2. 点击后弹出选择菜单：
   - `本地上传`
   - `从素材库选择`
3. 本地上传成功后展示缩略图。
4. 从素材库选择时跳转到素材管理并进入选图模式。

## 10. 表单校验规则

| 模块 | 校验规则 |
| --- | --- |
| 文章 | 标题建议必填；正文可在灵感状态为空，但标记已完成时必须有正文 |
| 文章素材 | 标题必填，正文必填 |
| 媒体包 | 标题必填，至少包含 1 个图片或视频 |
| 内容策略 | 策略名称必填 |
| 风格 | 名称必填，提示词必填 |
| 信源 | 信源名称必填，状态必填，类型必填 |
| 模型 | 协议、模型名称、模型 ID、Base URL、API Key、状态必填 |

所有新增 / 编辑表单字段必须有可见 label，不允许仅依赖 placeholder。

## 11. 前端开发阶段

### 阶段 0：项目脚手架

目标：搭建可运行的 Vue 前端基础。

任务：

1. 创建 Vite + Vue 3 + TypeScript 项目。
2. 接入 Naive UI。
3. 配置 Vue Router。
4. 配置 Pinia。
5. 搭建 `MainLayout`。
6. 接入统一主题变量。
7. 建立 mock 数据。

验收：

- 左侧导航可切换所有模块。
- 所有页面路由可访问。
- Naive UI 主题风格与当前原型接近。

### 阶段 1：配置类模块

目标：优先完成低耦合 CRUD 页面。

范围：

1. 风格管理
2. 内容策略
3. 信源管理
4. 模型管理

验收：

- 默认列表视图。
- 支持网格 / 列表切换。
- 支持分页。
- 新增 / 编辑弹窗可用。
- 删除确认可用。
- 模型 API Key 脱敏展示。
- 所有字段均有 label。

### 阶段 2：核心闭环页面

目标：完成热点雷达、素材管理、创作工作台的核心闭环。

范围：

1. 热点雷达选中热点。
2. 热点转素材。
3. 热点引用到工作台并自动保存到素材库。
4. 素材管理文章素材 / 媒体包展示。
5. 媒体包缩略图展示。
6. 工作台引用素材。
7. 工作台封面图片本地上传 / 素材库选择。
8. 工作台标签输入。

验收：

- 热点卡片勾选和高亮可用。
- 点击热点标题打开详情弹窗。
- 素材列表不支持行内编辑。
- 素材新增 / 编辑弹窗可用。
- 媒体包上传后展示缩略图。
- 从工作台进入素材库选图后，可选择媒体包内图片并回到工作台。

### 阶段 3：文章管理与工作台联动

目标：文章统一管理，并可进入工作台编辑。

范围：

1. 文章列表。
2. 状态筛选。
3. 新建文章。
4. 点击详情 / 编辑进入工作台。
5. 保存草稿。
6. 标记已完成。
7. 归档 / 恢复。
8. 删除。

验收：

- 文章管理无右侧详情区域。
- 点击文章后进入工作台并带入数据。
- 文章状态转换符合规格。

### 阶段 4：AI 能力接入

目标：把模型配置、风格管理、内容策略与 AI 生成链路打通。

范围：

1. 首页推荐创作角度。
2. AI 根据素材生成文章。
3. 文章素材 AI 摘要生成。
4. 热点内容摘要。

验收：

- 生成结果可写入工作台正文。
- 用户可以继续手动编辑。
- 生成过程失败时有明确错误提示。

### 阶段 5：体验打磨与测试

目标：提升稳定性和可用性。

范围：

1. 空状态。
2. 加载状态。
3. 错误状态。
4. 删除确认。
5. 表单校验提示。
6. 移动端或窄屏基础适配。
7. E2E 核心流程测试。

## 12. 测试建议

### 12.1 单元测试

建议覆盖：

1. 状态枚举映射。
2. 关键字去重与分割逻辑。
3. API Key 脱敏显示。
4. Pinia Store action。
5. 分页回退逻辑。

### 12.2 组件测试

建议覆盖：

1. `TagInput` 输入、确认、删除标签。
2. `ViewToggle` 切换视图。
3. `MaterialEditorModal` 不同素材类型字段展示。
4. `MediaPackImagePicker` 多选图片。
5. `CoverImageUploadMenu` 本地上传和素材库选择入口。

### 12.3 E2E 测试

核心路径：

1. 热点雷达搜索热点。
2. 勾选热点。
3. 引用到工作台。
4. 系统自动保存素材。
5. 工作台展示引用素材。
6. AI 根据素材生成文章。
7. 添加封面图和标签。
8. 保存为草稿。
9. 在文章管理中打开文章继续编辑。

## 13. 开发注意事项

1. 当前系统为个人使用，暂不做管理员和权限分层。
2. 发布和数据复盘暂不开发。
3. 独立 AI 创作助手暂不开发。
4. 素材库是热点雷达和工作台之间的关键中间层，任何被引用的热点都必须进入素材库。
5. 工作台应以正文编辑为主，不要让素材区、按钮区、说明文本占用过多空间。
6. 所有配置类新增 / 编辑均通过弹窗完成，避免页面跳转打断管理体验。
7. 删除操作必须二次确认。
8. 前端列表中不要展示 API Key 明文。
9. 所有表单字段必须有 label。
10. 保留原型中的温和纸张感和墨绿色主色，但组件实现应尽量使用 Naive UI。

