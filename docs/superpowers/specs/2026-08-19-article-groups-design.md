# 文章管理分组功能设计规格

> 日期：2026-08-19
> 状态：设计稿
> 范围：文章管理页（`/articles`）新增分组管理：创建/编辑/删除分组、给文章归组（多对多）、按分组筛选查看文章

## 背景

文章管理页（`apps/web/src/pages/ArticlePage.vue`）当前只有两类组织手段：

- **状态 Tab**：全部 / 灵感 / 待起稿 / 草稿 / 已完成 / 已归档（`query.status`）
- **关键词搜索**：标题 / 摘要 / 正文（`query.keyword`）

后端 `ArticleQueryDto` 仅支持 `status` / `timeRange` / `keyword` 三个筛选维度；`Article` 模型（`schema.prisma`）没有任何分组/归类字段。用户需要一种**跨状态的主题归类**手段（如"选题储备""待发布""已发布的坑"），并按分组快速筛选。

## 目标

1. 支持创建 / 重命名 / 改色 / 删除分组，分组带名称与可选颜色元数据。
2. 一篇文章可归入**多个**分组（多对多），支持整体设置归属与清空归属。
3. 文章管理页左侧新增分组栏（页内管理），点击分组筛选文章。
4. 分组筛选与状态 Tab、关键词搜索**组合生效**。
5. 分组自动排序（按创建时间升序），不引入手动排序。

## 非目标

1. 不做父子层级分组（树形）——本次为扁平分组。
2. 不设"未分组"入口——未归组文章只在"全部"视图出现。
3. 不做批量移动（多选文章一次归组）——本次单文章归组。
4. 不改工作台（workbench）页面：分组归属仅在文章管理页维护与展示。
5. 不做分组共享 / 权限（沿用现有用户隔离机制，实现时确认是否已有 userId 过滤）。

## 需求决策（澄清结论）

| 决策点 | 结论 |
| --- | --- |
| 归属模型 | 一篇文章可属于多个分组（多对多） |
| 功能范围 | 完整分组体系：名称 / 颜色元数据 |
| 呈现位置 | 文章管理页左侧分组栏（页内管理） |
| 未分组文章 | 不设"未分组"入口 |
| 分组排序 | 自动排序（createdAt 升序） |
| 筛选组合 | 分组 × 状态 × 关键词 组合生效 |

## 方案选择

采用**方案 A：独立分组表 + 关联表（多对多）**。理由：

- 与现有 `ArticleMaterial`（article × material 多对多）模式同构，Prisma 原生表达，代码风格一致。
- 多对多筛选走 `groupMembers: { some: { groupId } }`，天然支持分页与组合筛选。
- 分组元数据（名称/颜色）独立存储，删除分组级联清理中间表，无脏数据。
- 备选方案 B（Article 加 `groupIds` Json 数组）改动小但筛选/一致性差；方案 C（复用 tags）无法存颜色/排序，与目标冲突，均不采用。

## 数据模型

`apps/api/prisma/schema.prisma` 新增两个模型：

```prisma
model ArticleGroup {
  id        String        @id @default(uuid())
  name      String        @db.VarChar(64)
  color     String?       @db.VarChar(16)   // 可选：分组标识色
  createdAt DateTime      @default(now()) @map("created_at")
  updatedAt DateTime      @updatedAt @map("updated_at")

  members   ArticleGroupMember[]

  @@map("article_groups")
}

model ArticleGroupMember {
  articleId String        @map("article_id")
  groupId   String        @map("group_id")
  createdAt DateTime      @default(now()) @map("created_at")

  article   Article       @relation(fields: [articleId], references: [id], onDelete: Cascade)
  group     ArticleGroup  @relation(fields: [groupId], references: [id], onDelete: Cascade)

  @@id([articleId, groupId])
  @@index([groupId])
  @@map("article_group_members")
}
```

`Article` 模型仅加反向关系（不加字段）：

```prisma
groupMembers ArticleGroupMember[]
```

要点：

- 联合主键 `@@id([articleId, groupId])` 保证一对 (文章, 分组) 唯一，天然防重。
- 删除文章 / 删除分组均级联清理中间表。
- 分组列表按 `createdAt` 升序返回（自动排序，后建的在后面）。

## API 契约

扩展 `articles` 模块（controller / service / dto），共享类型放入 `@vibe-scribe/shared`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/articles/groups` | 分组列表（含每分组文章数 `_count.members`），按 createdAt 升序 |
| POST | `/api/articles/groups` | 创建分组：body `{ name: string, color?: string }`；name 必填、≤64、去空格后判重（409） |
| PATCH | `/api/articles/groups/:groupId` | 重命名 / 改颜色：body `{ name?, color? }`（至少传一个）；409 重名、404 不存在 |
| DELETE | `/api/articles/groups/:groupId` | 删除分组（级联清中间表，不影响文章）；404 不存在 |
| POST | `/api/articles/:id/groups` | 整体设置归属：body `{ groupIds: string[] }`（事务内先删后插；空数组 = 清空归属） |
| GET | `/api/articles?groupId=xxx` | 列表新增 `groupId` 筛选，与 status / keyword 组合生效 |

列表响应约定：

- 每个文章附带 `groupIds`（关联分组 id 数组），前端分组栏 / 卡片 chip 无需二次请求。
- 删除分组后前端若正选中该分组，回退到"全部"。

## 前端交互

### 布局改造（`ArticlePage.vue`）

现有布局为「ModuleHeader + 工具栏 + 状态 Tab + 文章卡片网格」。改造为**左侧分组栏 + 右侧文章区**：

```
┌──────────────┬──────────────────────────────────────┐
│  分组栏(240px) │  ModuleHeader（新建文章）             │
│              │  工具栏：搜索框 | 视图切换 | 搜索       │
│  ▸ 全部        │  状态 Tab：全部/灵感/待起稿/草稿/…     │
│  ▸ 选题储备    │  ┌──────────────────────────────┐   │
│  ▸ 待发布      │  │  文章卡片网格 / 列表           │   │
│  ▸ 已发布的坑  │  └──────────────────────────────┘   │
│              │  分页                               │
│  [+ 新建分组]  │                                    │
└──────────────┴──────────────────────────────────────┘
```

### 分组栏交互

- **分组列表**：每行 = 分组名 + 文章数徽标（来自 `_count`）；点击切换选中态，激活行高亮。
- **新建分组**：底部 `+ 新建分组` 按钮 → `NModal` 弹窗输入名称（必填、≤64 字符、重名 409 报错）、可选颜色选择器（预设色板 8 色）。
- **编辑 / 删除**：悬浮分组行出现"⋯"按钮 → 下拉菜单（重命名 / 改颜色 / 删除）；删除用 `NPopconfirm` 二次确认，删除后若正选中该分组自动回退"全部"。
- **选中分组**：点击分组 → 列表带 `groupId` 刷新；再次点击已选分组取消选中回"全部"。

### 文章卡片

- 卡片 / 列表行展示所属分组彩色 chip（最多 3 个，超出显示 `+n`）。
- "⋯"菜单提供"移动到分组"：`NSelect` 多选弹窗（复用 `MaterialCitationModal` 弹窗风格），确认后调 `POST /api/articles/:id/groups`。
- 列表响应已带 `groupIds`，归属变更后本地更新，不整页重载。

### 状态管理

- 新增 `useArticleGroups` 组合式函数（对齐 `useConfigModule` 模式）：封装分组列表加载、增删改 API、选中 groupId 状态。
- `groupId` 与 `status`、`keyword` 一并进入 `query` 对象，任一变化 `search()` 重置页码刷新。

## 错误处理与边界情况

### 校验与错误

| 场景 | 处理 |
| --- | --- |
| 创建分组名称空 / 超 64 字符 | `BadRequestException`（400），前端弹窗内联提示 |
| 创建 / 重命名重名 | `ConflictException`（409），"分组已存在"（去空格后大小写不敏感判重） |
| 删除分组 | 级联清中间表，不删文章；前端 `NPopconfirm` 二次确认 |
| 设置归属含不存在的 groupId | `BadRequestException`（400），整体拒绝（不做部分成功） |
| 操作不存在的分组 / 文章 | `NotFoundException`（404） |

### 边界情况

- 选中分组被删除 → 前端回退"全部"并刷新。
- 分组被删后文章旧 chip → 列表刷新后 `groupIds` 自然不含已删分组（中间表已级联清理）。
- 未分组文章 → 只在"全部"视图出现。
- 移动分组弹窗多选 → 支持提交空数组 `groupIds: []` 清空归属。
- 空分组 → 分组栏照常显示（徽标 0），允许保留。
- 并发归属变更 → 整体设置在事务内先删后插，避免残留脏中间行。

### 安全与性能

- 分组接口沿用现有鉴权；实现时确认 `articles` 模块是否已有用户隔离（userId 过滤），有则同步。
- 分组列表小量数据（单用户预计 < 50 组），不分页。
- `groupId` 筛选走 `groupMembers: { some: { groupId } }`，命中 `@@index([groupId])`。

## 测试与验证

### 后端（TDD，`articles.service.spec.ts`，mock Prisma）

- 创建分组：成功；name 空 / 超长 400；去空格重名 409；可选 color。
- 重命名 / 改颜色：成功；404；409 重名。
- 删除分组：成功级联；404；不影响文章。
- 设置归属：整体替换成功（先删后插）；空数组清空；非法 groupId 400。
- 列表筛选：`groupId` → 断言 `where.groupMembers.some.groupId`；与 status / keyword 组合。

`article-query.dto.spec.ts`：`groupId` 参数解析校验（可选、字符串）。

### 前端（vitest）

- `useArticleGroups.spec.ts`：状态机（加载、选中、增删改调用、删除后回退"全部"）。
- 组件交互（抽组件则测组件）：点击分组项 → 请求带 `groupId` 且页码重置；新建分组弹窗 → 提交调 API 刷新列表；删除分组 → NPopconfirm 确认后调 API 选中回退；文章卡片 chip 渲染（最多 3 + `+n`）。

### 数据库与端到端

- `npx prisma migrate dev --name add_article_groups`；如需演示数据更新 `seed.ts`（可选：种 2-3 个分组样例）。
- 手工验证路径：创建分组 → 归组文章 → 按分组筛选（叠加状态 / 关键词）→ 重命名 / 改色 → 删除分组回退 → 未分组文章在"全部"可见。
- 影响 API 的改动实测（curl 或浏览器）。

### 构建验证

- `cd apps/api && npx jest` + `npx nest build`
- `npm run build --workspace @vibe-scribe/web`（vue-tsc）
- 改动 shared 契约后 `npm run build --workspace @vibe-scribe/shared` 并同步消费方

## 定义完成（DoD）

- 测试绿（新增用例覆盖核心逻辑）
- 前后端构建通过（`nest build` + `vue-tsc`）
- 影响 API 的改动已实测（curl 或浏览器）
- 已提交，提交信息符合规范
