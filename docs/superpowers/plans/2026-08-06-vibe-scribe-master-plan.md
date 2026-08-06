# Vibe Scribe MVP Master 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 完成 Vibe Scribe MVP（灵感创伴）的工程底座、9 个一级页面、后端全部业务模块，并按 TDD 流程交付可运行的前后端闭环系统。

**Architecture:** 前后端同仓（npm workspaces 单仓）：`apps/web`（Vue 3 + TS + Vite + Pinia + Naive UI）、`apps/api`（NestJS + Prisma + MySQL 8）、`packages/shared`（共享类型/枚举）。后端按领域模块拆分 11 个 NestJS 模块，统一 ApiResponse 响应 + 全局异常过滤器，本地存储文件上传，API Key 加密存储。AI 能力前端两期 mock，第三期接真实模型。

**Tech Stack:** Vue 3 + TypeScript + Vite + Pinia + Vue Router + Naive UI；NestJS + Prisma + MySQL 8；Vitest（前端/后端单测）+ Jest（NestJS 默认）；npm workspaces。

**规范基线（用户已确认）:** `mvp-requirements-vnext.md` + `prisma-schema-draft.md` + `development-readiness.md`（08-05/08-06 系列），API 契约作端点结构参考，枚举按其对齐。

---

## 1. 文档冲突裁决（重要）

开发就绪说明书 08-06 与 MVP vNext 08-05、Prisma schema 草案 08-06 互相一致，作为规范基线。API 契约文档中的枚举/路径存在旧命名，统一按下方裁决对齐：

| 项 | 基线（采用） | API 契约（旧，弃用） |
| --- | --- | --- |
| 文章状态 | `idea` `ready_to_draft` `draft` `completed` `archived` | `inspiration` `draft` `completed` `archived` |
| 素材类型 | `article` `media_pack` | `article` `media_pack` |
| 素材来源 | `manual_upload` `hotspot_radar` | `manual` `hotspot` |
| 素材状态 | `active` `disabled` `archived` | `enabled` `disabled` |
| 启停状态（策略/信源/模型） | `active` `disabled` | `enabled` `disabled` |
| 风格状态 | `draft` `active` `disabled` `archived` | `draft` `enabled` `disabled` `archived` |
| 素材引用用途 | `reference` `cover_image` `evidence` | `reference` `image` 等 |
| 媒体类型 | `image` `video` | `image` `video` |
| 内容策略路径 | `/api/content-strategies` | `/api/strategies` |
| API 前缀 | 统一 `/api`，如 `/api/articles` | 同左 |

前端 UI 展示用中文标签（灵感/待起稿/草稿/已完成/已归档），接口与 DB 用上述英文枚举。

## 2. 工程结构（npm workspaces 单仓）

```text
vibe-scribe/
  package.json                # workspaces: ["apps/*", "packages/*"]
  .gitignore
  .env.example
  docs/
    deliverables/
    superpowers/plans/
  packages/
    shared/                   # 共享 TS 类型与枚举（@vibe-scribe/shared）
      package.json
      src/
        index.ts              # 枚举、常量、类型
        enums.ts
        types/
          common.ts  article.ts  material.ts  hotspot.ts
          strategy.ts  style.ts  source.ts  model.ts
  apps/
    api/                      # NestJS 后端
      package.json
      .env                    # DATABASE_URL、JWT_SECRET、STORAGE_DIR
      prisma/
        schema.prisma
        seed.ts
      src/
        main.ts
        app.module.ts
        common/
          response.ts         # ApiResponse<T> / PageResult<T>
          filters/            # 全局异常过滤器 → 统一错误码
          decorators/
        prisma/
          prisma.module.ts
          prisma.service.ts
        security/
          crypto.service.ts   # API Key 对称加密 + 脱敏
          mask-secret.ts
        modules/
          articles/  workbench/  materials/  media-files/  hotspots/
          dashboard/  content-strategies/  styles/  sources/  models/
          ai/  generation-traces/
      test/
    web/                      # Vue 3 前端
      package.json
      vite.config.ts
      index.html
      src/
        app/  router.ts  pinia.ts  naive-ui.ts
        assets/
        components/  common/  material/  hotspot/  article/  workbench/  config/
        layouts/  MainLayout.vue
        pages/    # 9 个页面
        stores/   # dashboard/hotspot/material/article/strategy/style/source/model
        services/ # http.ts + 11 个 api
        types/
        utils/    # date.ts status.ts keyword.ts mask.ts
  storage/
    uploads/                  # 本地上传文件（gitignore）
```

## 3. 统一响应与错误码

```ts
type ApiResponse<T> = { code: number; message: string; data: T }
type PageResult<T> = { items: T[]; page: number; pageSize: number; total: number }
```

| code | 含义 |
| --- | --- |
| 0 | 成功 |
| 40001 | 请求参数错误 |
| 40002 | 表单校验失败（data.field 指明字段） |
| 40400 | 数据不存在 |
| 40900 | 数据冲突 |
| 50000 | 服务内部错误 |
| 50010 | AI 模型调用失败 |
| 50020 | 文件上传失败 |

分页统一 `page`（默认 1）、`pageSize`（默认 20，≤100）、`keyword`。

## 4. 数据库（Prisma schema）

采用 `prisma-schema-draft.md` 的模型，仅做以下适配：
- `ArticleStatus` 含 `ready_to_draft`（草案已有）。
- 素材 `status` 用 `MaterialStatus`（active/disabled/archived）。
- 保留 `userId String?` 预留多用户。
- 搜索用 `contains`（LIKE）实现，MVP 不建 FULLTEXT。
- 初始 migration + `prisma/seed.ts` 种子数据（策略 2、风格 3、信源 2、模型 2、热点 6、文章 5、素材 3）。

## 5. 拆期计划（对应开发就绪说明书）

### Phase 0 · 工程底座
1. 初始化 npm workspaces 单仓 + 根 package.json + gitignore + .env.example。
2. `packages/shared`：全部枚举与类型定义 + Vitest 单测。
3. `apps/api`：NestJS 初始化、Prisma + MySQL 连接、schema + migration + seed、统一响应拦截器、全局异常过滤器、`POST /api/uploads`（单/批量）、CryptoService（加密/脱敏）。
4. `apps/web`：Vite + Vue3 + TS 初始化、Router 9 路由、Pinia、Naive UI 注册、MainLayout + 左侧导航、9 页面空壳、http client。
5. 验收：前端可启动访问 9 页面；后端可启动连 MySQL；migration 可执行；上传接口返回文件 URL；前端可调后端健康检查。

### Phase 1 · 基础管理模块（TDD 逐模块）
1. 内容策略 `/api/content-strategies`：CRUD + 启用/停用 + 设为当前。
2. 风格 `/api/styles`：CRUD + 启用/停用/归档。
3. 信源 `/api/sources`：CRUD + 启用/停用。
4. 模型 `/api/models`：CRUD + 启用/停用 + API Key 加密/脱敏 + 测试连接(mock)。
5. 素材 `/api/materials`：列表/搜索/类型筛选/分页、文章素材 CRUD、媒体包 CRUD（上传文件关联）、引用到工作台、删除前影响提示。
6. 文章 `/api/articles`：列表/状态筛选/分页、新建、归档/恢复、删除。
7. 工作台 `/api/workbench/articles/:id`：打开、保存、存草稿、标记完成、封面图（≤6 张 image）、添加/移除引用素材。
8. 前端对应 7 个页面：列表/网格切换、分页、弹窗增删改、删除确认、API Key 脱敏、字段固定 label。

### Phase 2 · 核心闭环（热点雷达 + 首页）
1. 热点 `/api/hotspots`：列表/搜索/信源/时间筛选/排序、详情、转素材、引用到工作台（自动入库 + 去重）。
2. 首页 `/api/dashboard`：概览统计 + 推荐角度（先规则生成）+ 推荐进入创作。
3. 前端热点雷达页（勾选/高亮/详情弹窗/转素材/引用工作台）+ 首页看板。
4. E2E：热点→转素材→素材管理查看；热点→引用工作台→自动入库。

### Phase 3 · AI 能力
1. AI 模块 `/api/ai`：生成初稿、素材摘要、角度推荐；先 mock 服务，接口签名固定。
2. GenerationTrace 全链路记录。
3. 工作台「AI 根据素材生成文章」按钮接入（结果写入编辑区，不自动保存，不覆盖用户正文）。
4. 验收：AI 调用失败降级不丢内容。

### Phase 4 · 体验与质量收口
1. 空态/加载/错误态优化。
2. 表单校验、删除确认、分页边界（删除当前页最后一条回退上一页）、上传失败处理。
3. 响应式布局。
4. 关键链路 E2E（webapp-testing skill）。

## 6. 测试策略

- **单元测试（Vitest/Jest）**：状态流转函数、素材去重、关键词 chip 分割、API Key 脱敏、媒体类型识别、CryptoService、DTO 校验。
- **接口测试**：全部 CRUD + 分页筛选 + 上传 + 热点转素材 + AI 失败降级。
- **E2E**：核心 5 条链路（开发就绪说明书 §8.3）。

## 7. 关键业务规则（实现必须遵守）

1. **文章状态机**：`idea → ready_to_draft → draft → completed → archived`；正文为空不能标记已完成；AI 生成正文后进入 `draft`；归档恢复回归档前状态。
2. **素材去重**：热点转素材时以 `hotspot_id`、`original_url`、标题去重，命中复用。
3. **引用而不复制**：文章只保存 ArticleMaterial 引用关系。
4. **API Key 安全**：前端提交明文 → 后端加密存储；列表/详情只返回 `apiKeyMasked`；编辑时 `apiKey` 为空表示不更新。
5. **自动保存**：工作台输入防抖保存草稿；AI 失败不覆盖正文；关键节点创建 ArticleVersion。
6. **删除保护**：被引用素材删除前提示影响（MVP：返回 40900 或软删除）。
7. **封面图**：最多 6 张，必须 image 类型。
8. **素材必填**：文章素材 `title`+`body`；媒体包 `title`+≥1 文件；所有素材必须有 `keyword`。

## 8. 每期验收 Checklist

- [ ] Phase 0：前后端可启动、migration 可执行、上传可返回 URL、健康检查可通
- [ ] Phase 1：6 个基础模块 CRUD + 分页筛选 + 弹窗 + 脱敏 + label 齐全
- [ ] Phase 2：热点转素材/引用工作台/首页推荐闭环可用
- [ ] Phase 3：AI 生成可用且失败不丢内容，GenerationTrace 记录完整
- [ ] Phase 4：E2E 5 条链路通过，删除确认/分页边界/校验完整

---

**执行方式：** 使用 `executing-plans` 逐 Task TDD 执行，每完成一个模块跑测试并 commit。各 Phase 的细粒度 TDD 任务计划在执行时按本 Master 拆分到 `docs/superpowers/plans/` 下。
