# Vibe Scribe · 技术实现方案草案 v0.1

**文档状态**：开发前技术草案  
**编制日期**：2026-08-06  
**已确认技术栈**：

```text
前端：Vue 3 + TypeScript + Vite + Pinia + Vue Router + Naive UI
后端：Node.js + NestJS + Prisma
数据库：MySQL 8
文件：本地存储起步，预留对象存储适配
AI：后端统一封装模型调用
```

## 1. 工程结构建议

建议采用前后端同仓管理，便于个人项目快速开发和统一类型约束。

```text
vibe-scribe/
  apps/
    web/                 # Vue 3 前端
    api/                 # NestJS 后端
  packages/
    shared/              # 共享类型、枚举、工具函数
  storage/
    uploads/             # 本地上传文件，开发环境使用
  docs/
    deliverables/
  docker-compose.yml
  package.json
```

如果希望先降低复杂度，也可以第一版只做：

```text
frontend/
backend/
docs/
```

但从长期看，`apps + packages` 更适合后续共享 TypeScript 类型。

## 2. 前端实现方案

### 2.1 前端目录

```text
apps/web/src/
  app/
    router.ts
    pinia.ts
    naive-ui.ts
  assets/
  components/
    common/
      ModuleHeader.vue
      ViewToggle.vue
      PaginationBar.vue
      TagInput.vue
      ConfirmDelete.vue
    material/
      MaterialCard.vue
      MaterialEditorModal.vue
      MediaPackThumbs.vue
      MediaPickerModal.vue
    hotspot/
      HotspotCard.vue
      HotspotDetailModal.vue
    article/
      ArticleCard.vue
    workbench/
      CoverImagePicker.vue
      ReferencedMaterialPanel.vue
      ArticleEditor.vue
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
  stores/
    article.store.ts
    material.store.ts
    hotspot.store.ts
    config.store.ts
  services/
    http.ts
    article.api.ts
    material.api.ts
    hotspot.api.ts
    config.api.ts
    ai.api.ts
  types/
```

### 2.2 路由设计

| 路径 | 页面 | 说明 |
| --- | --- | --- |
| `/` | HomePage | 首页推荐创作角度 |
| `/hotspots` | HotspotRadarPage | 热点雷达 |
| `/materials` | MaterialPage | 素材管理 |
| `/workbench/:articleId?` | WorkbenchPage | 创作工作台 |
| `/articles` | ArticlePage | 文章管理 |
| `/strategies` | StrategyPage | 内容策略 |
| `/styles` | StylePage | 风格管理 |
| `/sources` | SourcePage | 信源管理 |
| `/models` | ModelPage | 模型管理 |

### 2.3 Naive UI 组件映射

| 原型能力 | Naive UI 组件 |
| --- | --- |
| 页面按钮 | `NButton` |
| 表单 | `NForm`、`NFormItem`、`NInput`、`NSelect` |
| 弹窗 | `NModal`、`NDrawer` |
| 删除确认 | `NPopconfirm` 或 `dialog.warning` |
| 分页 | `NPagination` |
| 标签 chip | `NTag` + `NInput` |
| 文件上传 | `NUpload` |
| 卡片 | `NCard` |
| 列表/网格切换 | `NButtonGroup` |
| 消息提示 | `NMessageProvider` |

### 2.4 前端状态管理

Pinia 建议只管理跨页面状态：

| Store | 管理内容 |
| --- | --- |
| `useArticleStore` | 当前文章、文章列表、文章状态筛选 |
| `useMaterialStore` | 素材列表、素材筛选、媒体包选图上下文 |
| `useHotspotStore` | 热点列表、已选热点 ID |
| `useConfigStore` | 当前策略、风格、信源、模型配置缓存 |

弹窗内部表单状态建议放在组件本地，不进入全局 store。

## 3. 后端实现方案

### 3.1 NestJS 模块拆分

```text
apps/api/src/
  main.ts
  app.module.ts
  common/
    decorators/
    filters/
    interceptors/
    pipes/
    response.ts
  modules/
    articles/
    workbench/
    materials/
    hotspots/
    dashboard/
    content-strategies/
    styles/
    sources/
    models/
    ai/
    files/
    generation-traces/
  prisma/
    prisma.module.ts
    prisma.service.ts
  security/
    crypto.service.ts
```

### 3.2 后端服务职责

| Service | 职责 |
| --- | --- |
| `ArticleService` | 文章 CRUD、状态流转、归档恢复 |
| `WorkbenchService` | 打开工作台、自动保存、素材引用、封面图 |
| `MaterialService` | 素材 CRUD、媒体包、热点转素材、去重 |
| `HotspotService` | 热点搜索、详情、批量选择转换 |
| `DashboardService` | 首页统计和推荐角度聚合 |
| `ContentStrategyService` | 内容策略 CRUD、设为当前 |
| `StyleService` | 风格 CRUD、状态管理 |
| `SourceService` | 信源 CRUD、启停 |
| `ModelConfigService` | 模型 CRUD、API Key 加密和脱敏 |
| `AIService` | 模型调用统一入口 |
| `GenerationTraceService` | AI 调用追溯 |
| `FileService` | 上传、缩略图、文件地址生成 |

## 4. MySQL 表结构草案

> 说明：字段名使用 snake_case，后端 DTO 可转换为 camelCase。

### 4.1 articles

```sql
CREATE TABLE articles (
  id VARCHAR(36) PRIMARY KEY,
  title VARCHAR(255) NULL,
  topic VARCHAR(255) NULL,
  angle VARCHAR(255) NULL,
  summary TEXT NULL,
  body LONGTEXT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'idea',
  tags JSON NULL,
  cover_image_ids JSON NULL,
  strategy_id VARCHAR(36) NULL,
  style_id VARCHAR(36) NULL,
  archived_from_status VARCHAR(32) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_articles_status (status),
  INDEX idx_articles_updated_at (updated_at)
);
```

### 4.2 materials

```sql
CREATE TABLE materials (
  id VARCHAR(36) PRIMARY KEY,
  type VARCHAR(32) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  keyword VARCHAR(255) NOT NULL,
  keywords JSON NULL,
  ai_summary TEXT NULL,
  body LONGTEXT NULL,
  my_thought TEXT NULL,
  source_type VARCHAR(32) NOT NULL DEFAULT 'manual_upload',
  source_text VARCHAR(255) NULL,
  original_url VARCHAR(1024) NULL,
  source_id VARCHAR(36) NULL,
  hotspot_id VARCHAR(36) NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  collected_at VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_materials_type (type),
  INDEX idx_materials_status (status),
  INDEX idx_materials_hotspot_id (hotspot_id),
  FULLTEXT INDEX ft_materials_search (title, description, keyword, ai_summary, body, my_thought)
);
```

### 4.3 media_files

```sql
CREATE TABLE media_files (
  id VARCHAR(36) PRIMARY KEY,
  material_id VARCHAR(36) NOT NULL,
  kind VARCHAR(16) NOT NULL,
  name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(128) NULL,
  size BIGINT NULL,
  url VARCHAR(1024) NOT NULL,
  thumbnail_url VARCHAR(1024) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_media_files_material_id (material_id),
  CONSTRAINT fk_media_files_material
    FOREIGN KEY (material_id) REFERENCES materials(id)
    ON DELETE CASCADE
);
```

### 4.4 article_materials

```sql
CREATE TABLE article_materials (
  id VARCHAR(36) PRIMARY KEY,
  article_id VARCHAR(36) NOT NULL,
  material_id VARCHAR(36) NOT NULL,
  usage_type VARCHAR(32) NOT NULL DEFAULT 'reference',
  note VARCHAR(255) NULL,
  added_by VARCHAR(32) NOT NULL DEFAULT 'user',
  added_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_article_material (article_id, material_id, usage_type),
  INDEX idx_article_materials_article_id (article_id),
  INDEX idx_article_materials_material_id (material_id),
  CONSTRAINT fk_article_materials_article
    FOREIGN KEY (article_id) REFERENCES articles(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_article_materials_material
    FOREIGN KEY (material_id) REFERENCES materials(id)
    ON DELETE CASCADE
);
```

### 4.5 hotspots

```sql
CREATE TABLE hotspots (
  id VARCHAR(36) PRIMARY KEY,
  type VARCHAR(32) NOT NULL DEFAULT 'article',
  title VARCHAR(255) NOT NULL,
  keyword VARCHAR(255) NOT NULL,
  summary TEXT NULL,
  content LONGTEXT NULL,
  source_id VARCHAR(36) NULL,
  source_text VARCHAR(255) NULL,
  source_url VARCHAR(1024) NULL,
  collected_at VARCHAR(255) NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_hotspots_type (type),
  INDEX idx_hotspots_status (status),
  FULLTEXT INDEX ft_hotspots_search (title, keyword, summary, content)
);
```

### 4.6 content_strategies

```sql
CREATE TABLE content_strategies (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  industry VARCHAR(255) NOT NULL DEFAULT '通用',
  description TEXT NULL,
  audience TEXT NOT NULL,
  business_goal TEXT NULL,
  pain_points TEXT NULL,
  angles TEXT NULL,
  tone TEXT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_content_strategies_status (status),
  INDEX idx_content_strategies_current (is_current)
);
```

### 4.7 styles

```sql
CREATE TABLE styles (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  prompt LONGTEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_styles_status (status)
);
```

### 4.8 sources

```sql
CREATE TABLE sources (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  type VARCHAR(64) NOT NULL,
  url VARCHAR(1024) NULL,
  reliability VARCHAR(32) NULL,
  description TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sources_status (status),
  INDEX idx_sources_type (type)
);
```

### 4.9 model_configs

```sql
CREATE TABLE model_configs (
  id VARCHAR(36) PRIMARY KEY,
  protocol VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  model_id VARCHAR(255) NOT NULL,
  base_url VARCHAR(1024) NOT NULL,
  api_key_encrypted TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  purpose VARCHAR(255) NULL,
  description TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_model_configs_status (status)
);
```

### 4.10 generation_traces

```sql
CREATE TABLE generation_traces (
  id VARCHAR(36) PRIMARY KEY,
  target_type VARCHAR(64) NOT NULL,
  target_id VARCHAR(36) NULL,
  action VARCHAR(64) NOT NULL,
  model_config_id VARCHAR(36) NULL,
  request_snapshot JSON NULL,
  response_snapshot JSON NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  error_message TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_generation_traces_target (target_type, target_id),
  INDEX idx_generation_traces_model (model_config_id)
);
```

### 4.11 article_versions

```sql
CREATE TABLE article_versions (
  id VARCHAR(36) PRIMARY KEY,
  article_id VARCHAR(36) NOT NULL,
  title VARCHAR(255) NULL,
  body LONGTEXT NULL,
  source VARCHAR(32) NOT NULL,
  generation_trace_id VARCHAR(36) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_article_versions_article_id (article_id),
  CONSTRAINT fk_article_versions_article
    FOREIGN KEY (article_id) REFERENCES articles(id)
    ON DELETE CASCADE
);
```

## 5. OpenAPI 草案

### 5.1 通用响应格式

```ts
type ApiResponse<T> = {
  code: number
  message: string
  data: T
}

type PageResult<T> = {
  items: T[]
  page: number
  pageSize: number
  total: number
}
```

### 5.2 核心接口分组

| 分组 | 路径前缀 | 说明 |
| --- | --- | --- |
| Dashboard | `/api/dashboard` | 首页统计和推荐 |
| Hotspots | `/api/hotspots` | 热点雷达 |
| Materials | `/api/materials` | 素材管理 |
| MediaFiles | `/api/media-files` | 媒体文件 |
| Workbench | `/api/workbench` | 创作工作台 |
| Articles | `/api/articles` | 文章管理 |
| Strategies | `/api/content-strategies` | 内容策略 |
| Styles | `/api/styles` | 风格管理 |
| Sources | `/api/sources` | 信源管理 |
| Models | `/api/models` | 模型管理 |
| AI | `/api/ai` | AI 生成与摘要 |

### 5.3 第一阶段接口优先级

第一阶段只需要实现 CRUD 和核心闭环，不必一开始接真实 AI。

| 优先级 | 接口 |
| --- | --- |
| P0 | 文章、素材、内容策略、风格、信源、模型 CRUD |
| P0 | 文件上传、媒体包文件列表 |
| P0 | 热点列表、热点详情、热点转素材 |
| P0 | 工作台打开、保存、添加/移除素材引用 |
| P1 | 首页推荐角度接口，可先规则生成 |
| P1 | AI 生成初稿接口，可先 mock |
| P2 | 模型测试连接、真实 AI 摘要、真实热点采集 |

## 6. 第 0 期任务清单

目标：把工程底座搭起来。

### 6.1 前端

- 初始化 Vue 3 + TypeScript + Vite。
- 安装 Vue Router、Pinia、Naive UI。
- 建立 `MainLayout` 和左侧导航。
- 建立模块头 `ModuleHeader`。
- 建立 HTTP Client。
- 建立全局消息、弹窗、删除确认封装。
- 建立基础路由页面空壳。

### 6.2 后端

- 初始化 NestJS。
- 安装 Prisma 和 MySQL 驱动。
- 配置 `.env`。
- 建立 Prisma schema。
- 建立统一响应结构。
- 建立全局异常过滤器。
- 建立文件上传模块。
- 建立 API Key 加密服务。

### 6.3 数据库

- 准备 MySQL 8。
- 建立开发库。
- 执行初始 migration。
- 插入原型演示种子数据。

### 6.4 验收

- 前端可启动并访问 9 个一级页面。
- 后端可启动并连接 MySQL。
- Prisma migration 可重复执行。
- 文件上传接口可返回文件 URL。
- 前端可以调用后端健康检查接口。

## 7. 第 1 期任务清单

目标：完成基础管理模块。

### 7.1 素材管理

- 素材列表、搜索、类型筛选、分页。
- 媒体包缩略图展示。
- 新增/编辑文章素材弹窗。
- 新增/编辑媒体包弹窗。
- 关键词 chip 输入。
- 媒体上传和包内文件管理。
- 删除确认。

### 7.2 文章管理

- 文章列表、状态筛选、分页。
- 新建文章。
- 删除文章。
- 点击进入工作台。
- 状态统计。

### 7.3 内容策略

- 列表、搜索、分页。
- 新增/编辑弹窗。
- 启用/停用。
- 设为当前。
- 删除。

### 7.4 风格管理

- 列表、搜索、分页。
- 新增/编辑弹窗。
- 启用/停用。
- 删除。

### 7.5 信源管理

- 列表、搜索、状态筛选。
- 新增/编辑弹窗。
- 启用/停用。
- 删除。

### 7.6 模型管理

- 列表、搜索、状态筛选。
- 新增/编辑弹窗。
- API Key 加密保存。
- 列表脱敏展示。
- 启用/停用。
- 删除。

## 8. 第 2 期任务清单

目标：完成核心闭环。

- 热点雷达搜索和详情。
- 热点勾选高亮。
- 热点转素材。
- 热点直接引用到工作台。
- 工作台打开文章。
- 工作台自动保存标题、正文、标签、封面。
- 工作台添加/移除引用素材。
- 从素材库媒体包选择封面图片。
- 首页推荐角度列表。
- 首页推荐角度进入工作台。

## 9. 关键技术注意事项

### 9.1 MySQL JSON 字段使用边界

适合 JSON：

- `tags`
- `keywords`
- `cover_image_ids`
- AI 请求/响应快照

不适合 JSON：

- 文章与素材关系。
- 媒体包文件。
- 模型配置。
- 状态字段。

### 9.2 API Key 安全

- 前端提交明文 API Key。
- 后端使用对称加密后写入 `api_key_encrypted`。
- 列表接口只返回脱敏字符串。
- 详情接口也不返回明文。
- 调用模型时后端解密使用。

### 9.3 文件存储

第一版本地存储：

```text
storage/uploads/YYYY/MM/{fileId}.{ext}
```

数据库只存：

- `url`
- `thumbnail_url`
- `mime_type`
- `size`

后续切 MinIO、OSS 或 S3 时，只替换 `FileStorageAdapter`。

### 9.4 AI 调用

- 前两期可 mock。
- 第三期接真实模型。
- 所有调用必须写 `generation_traces`。
- AI 结果不得静默覆盖用户已编辑正文。

## 10. 建议下一步

1. 以本文为基础确认工程目录。
2. 生成 Prisma schema。
3. 生成 NestJS 模块任务清单。
4. 生成 Vue 页面和组件任务清单。
5. 开始第 0 期工程初始化。

