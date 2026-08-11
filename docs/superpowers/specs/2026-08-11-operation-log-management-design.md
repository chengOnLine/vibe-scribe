# 日志管理模块设计规格

> 日期：2026-08-11  
> 状态：设计稿，未进入开发  
> 范围：系统操作行为日志，不替代 AI 生成链路已有的 `GenerationTrace`，也不替代定时任务运行记录 `ScheduledTaskRun`

## 背景

Vibe Scribe 目前已经具备内容策略、风格、信源、热点、素材、文章、工作台、模型、定时任务、首页推荐等核心模块。随着功能变多，系统需要一个统一的日志管理模块，尽可能细粒度地记录“谁在什么时候对什么对象做了什么，结果如何，变更了哪些字段”。

现有系统已有两类专用记录：

- `GenerationTrace`：记录 AI 生成、摘要、改写、推荐等模型调用链路。
- `ScheduledTaskRun`：记录定时任务的运行结果。

新日志管理模块应作为更通用的“操作审计层”，覆盖用户操作、系统操作、AI 编排操作、定时任务触发的业务变更，并能与上述专用记录互相关联。

## 目标

1. 记录尽可能细粒度的系统操作行为。
2. 支持按模块、动作、对象、操作者、结果、时间范围、关键词查询。
3. 支持查看单条日志详情，包括请求信息、变更前后摘要、错误信息、关联 trace/task。
4. 对敏感字段做脱敏，避免 API Key、正文大字段、上传文件内容等直接进入日志。
5. 日志写入失败不影响主业务流程。
6. 前端提供“日志管理”页面，作为侧边栏核心模块入口。

## 非目标

1. 不做用户登录/权限体系。当前 `userId` 仍按现有可空字段设计预留。
2. 不做外部日志平台接入，例如 ELK、Datadog、Sentry。
3. 不把所有请求体全文存储到日志。日志记录摘要、字段级 diff 和必要上下文。
4. 不把 `GenerationTrace` 合并进操作日志表。两者保持独立，通过 `correlationId` / `traceId` 关联。
5. 不在本阶段实现日志导出、长期归档、自动清理任务；只预留字段和索引。

## 核心概念

### Actor 操作者

记录动作来源：

- `user`：前端用户主动操作。
- `system`：系统自动行为，例如推荐刷新中自动补采热点。
- `ai`：AI 参与的业务行为，例如 AI 摘要、AI 生成初稿。
- `scheduled_task`：定时任务触发的行为。

当前没有完整账号体系时：

- `actorType` 必填。
- `actorId` 可空。
- `actorName` 可空，默认可记录为 `本地用户`、`系统`、`AI`、`定时任务`。

### Module 模块

日志归属模块使用英文稳定值，前端展示中文标签。推荐模块集合：

- `dashboard`
- `hotspots`
- `materials`
- `articles`
- `workbench`
- `content_strategies`
- `styles`
- `sources`
- `models`
- `scheduled_tasks`
- `ai`
- `files`

### Action 动作

动作命名使用“动词 + 业务语义”的稳定值，便于筛选和统计。第一阶段建议覆盖：

- 通用 CRUD：`create`、`update`、`delete`、`archive`、`restore`、`enable`、`disable`
- 内容链路：`save_draft`、`generate_draft`、`rewrite`、`complete_article`
- 素材链路：`upload_file`、`create_material`、`update_material`、`convert_hotspot_to_material`、`cite_material`
- 热点链路：`collect_hotspots`、`enrich_hotspot`、`cleanup_hotspots`
- 推荐链路：`refresh_recommendations`、`start_writing_from_recommendation`
- 配置链路：`set_current_strategy`、`test_model_connection`
- 定时任务：`run_task`、`update_task_config`

### Target 操作对象

记录被操作的业务对象：

- `targetType`：例如 `article`、`material`、`hotspot`、`style`、`model_config`
- `targetId`：对象 ID，可空，批量操作可记录主对象或为空
- `targetTitle`：对象标题/名称快照，便于列表直接阅读

批量操作使用 `metadata.affectedIds`、`metadata.affectedCount` 记录受影响对象。

### Result 结果

结果分为：

- `success`
- `failed`
- `partial_success`

失败日志必须记录：

- `errorCode`
- `errorMessage`

## 数据模型设计

新增 Prisma enum：

```prisma
enum OperationActorType {
  user
  system
  ai
  scheduled_task
}

enum OperationResult {
  success
  failed
  partial_success
}
```

新增 Prisma model：

```prisma
model OperationLog {
  id              String             @id @default(uuid())
  actorType       OperationActorType @map("actor_type")
  actorId         String?            @map("actor_id") @db.VarChar(64)
  actorName       String?            @map("actor_name") @db.VarChar(255)

  module          String             @db.VarChar(64)
  action          String             @db.VarChar(64)
  result          OperationResult    @default(success)

  targetType      String?            @map("target_type") @db.VarChar(64)
  targetId        String?            @map("target_id") @db.VarChar(64)
  targetTitle     String?            @map("target_title") @db.VarChar(255)

  summary         String             @db.VarChar(512)
  detail          Json?
  diff            Json?
  metadata        Json?

  requestId       String?            @map("request_id") @db.VarChar(64)
  correlationId   String?            @map("correlation_id") @db.VarChar(64)
  traceId         String?            @map("trace_id") @db.VarChar(64)
  taskRunId       String?            @map("task_run_id") @db.VarChar(64)

  method          String?            @db.VarChar(16)
  path            String?            @db.VarChar(255)
  ip              String?            @db.VarChar(64)
  userAgent       String?            @map("user_agent") @db.VarChar(512)

  durationMs      Int?               @map("duration_ms")
  errorCode       String?            @map("error_code") @db.VarChar(64)
  errorMessage    String?            @map("error_message") @db.Text

  createdAt       DateTime           @default(now()) @map("created_at")

  @@index([createdAt])
  @@index([module, action])
  @@index([targetType, targetId])
  @@index([actorType, actorId])
  @@index([result])
  @@index([requestId])
  @@index([correlationId])
  @@map("operation_logs")
}
```

### 字段说明

| 字段 | 说明 |
| --- | --- |
| `summary` | 人类可读的一句话摘要，例如“更新内容策略：AI 开发者热点行动指南” |
| `detail` | 操作上下文摘要，例如请求参数脱敏后快照 |
| `diff` | 字段级变更，格式为 `{ field: { before, after } }` |
| `metadata` | 批量结果、业务补充字段、相关 ID 列表 |
| `requestId` | 一次 HTTP 请求的 ID |
| `correlationId` | 一条业务链路的 ID，例如刷新推荐触发采集、AI 推荐、写入机会 |
| `traceId` | 关联 `GenerationTrace.id` |
| `taskRunId` | 关联 `ScheduledTaskRun.id` |

## 脱敏规则

日志入库前统一经过 `OperationLogSanitizer`。

必须脱敏的字段名：

- `apiKey`
- `apiKeyEncrypted`
- `authorization`
- `cookie`
- `password`
- `token`
- `secret`

大字段截断规则：

- `body`、`content`、`prompt`、`response` 最大保留 500 字符摘要。
- 数组最大保留前 20 项，并记录 `truncated: true`。
- 对象递归深度最大 4 层。

文件相关规则：

- 记录文件名、MIME、大小、URL、kind。
- 不记录二进制内容。

## 日志采集方式

采用“显式业务日志 + 轻量请求上下文”的组合。

### 显式业务日志

每个业务 service 在关键动作成功后调用：

```ts
operationLogs.record({
  actorType: 'user',
  module: 'materials',
  action: 'create_material',
  targetType: 'material',
  targetId: material.id,
  targetTitle: material.title,
  summary: `创建素材：${material.title}`,
  detail: { type: material.type, sourceType: material.sourceType },
})
```

失败日志不要求每个 service 手写。第一阶段由全局异常过滤器或拦截器记录 HTTP 层失败摘要；需要业务语义的失败再显式补充。

### 请求上下文

新增 request context 中间件或拦截器，为每个请求生成：

- `requestId`
- `startedAt`
- `method`
- `path`
- `ip`
- `userAgent`

`OperationLogsService.record()` 可自动读取上下文，避免每次调用都传。

### 自动记录策略

第一阶段不做“全量自动记录每个 HTTP 请求”，原因：

1. 噪音太大。
2. 很难准确知道业务对象标题和字段 diff。
3. 容易把敏感请求体误入库。

第一阶段只自动记录失败请求，成功行为由业务 service 显式记录。

## 首期必须记录的操作

### 内容策略

- 创建策略
- 更新策略
- 删除/停用策略
- 设为当前策略
- 更新平台风格绑定

### 风格管理

- 创建风格
- 更新风格
- 启用/停用/归档风格
- 更新适用平台

### 信源管理

- 创建信源
- 更新信源
- 启用/停用信源

### 模型管理

- 创建模型配置
- 更新模型配置
- 启用/停用模型
- 测试模型连接

敏感要求：模型日志不得记录明文 API Key 或加密后的 API Key。

### 热点雷达

- 采集热点
- AI 补全摘要/关键词
- 清理无正文热点
- 转为素材
- 引用到工作台

### 素材管理

- 创建文章素材
- 创建媒体包
- 更新素材
- 删除/归档素材
- 上传文件

### 文章管理和工作台

- 创建文章
- 打开推荐去创作并创建文章
- 保存工作台正文
- AI 生成初稿
- AI 改写
- 添加/移除素材引用
- 设置封面图
- 标记完成
- 归档/恢复/删除文章

### 首页推荐

- 刷新推荐
- 推荐降级为规则生成
- 点击“去创作”

### 定时任务

- 更新任务配置
- 手动运行任务
- 自动运行任务结果与 `ScheduledTaskRun` 关联

## API 设计

统一前缀：`/api/operation-logs`

### 查询列表

```http
GET /api/operation-logs?page=1&pageSize=20&module=materials&action=create_material&result=success&keyword=AI&dateFrom=2026-08-01&dateTo=2026-08-11
```

返回：

```ts
{
  items: OperationLogListItem[]
  total: number
  page: number
  pageSize: number
}
```

列表项字段：

```ts
type OperationLogListItem = {
  id: string
  actorType: OperationActorType
  actorName: string | null
  module: string
  action: string
  result: OperationResult
  targetType: string | null
  targetId: string | null
  targetTitle: string | null
  summary: string
  durationMs: number | null
  createdAt: string
}
```

### 查看详情

```http
GET /api/operation-logs/:id
```

返回列表项全部字段，并增加：

- `detail`
- `diff`
- `metadata`
- `requestId`
- `correlationId`
- `traceId`
- `taskRunId`
- `method`
- `path`
- `ip`
- `userAgent`
- `errorCode`
- `errorMessage`

### 查询筛选项

```http
GET /api/operation-logs/facets
```

返回：

```ts
{
  modules: { value: string; label: string }[]
  actions: { value: string; label: string; module?: string }[]
  results: { value: OperationResult; label: string }[]
  actorTypes: { value: OperationActorType; label: string }[]
}
```

## 前端页面设计

新增侧边栏入口：“日志管理”。

页面路径：`/operation-logs`

页面结构：

1. 顶部 `ModuleHeader`
   - index 建议 `09`
   - 标题：日志管理
   - 描述：细粒度记录系统操作、AI 行为和异常链路

2. 筛选栏
   - 搜索框：摘要、目标标题、错误信息
   - 模块筛选
   - 动作筛选
   - 结果筛选
   - 操作者类型筛选
   - 时间范围筛选

3. 列表
   - 时间
   - 模块
   - 动作
   - 结果
   - 操作者
   - 对象
   - 摘要
   - 耗时
   - 查看详情按钮

4. 详情弹窗
   - 基本信息
   - 请求上下文
   - 目标对象
   - 字段变更 diff
   - 详情 JSON
   - 错误信息
   - 关联 trace/task ID

## UI 规则

- `success` 使用绿色标签。
- `failed` 使用红色标签。
- `partial_success` 使用橙色标签。
- `ai`、`system`、`scheduled_task` 操作者用不同浅色标签。
- JSON 区块默认折叠，避免页面过长。
- 长字段单行截断，详情弹窗中完整展示。

## 与现有模块的关系

### 与 GenerationTrace

AI 行为仍由 `GenerationTrace` 保存模型请求/响应摘要。操作日志只记录业务层发生了“AI 生成初稿”这件事，并通过 `traceId` 关联。

### 与 ScheduledTaskRun

定时任务本身运行状态仍由 `ScheduledTaskRun` 保存。操作日志记录任务对业务数据造成的影响，例如“采集新增 12 条热点、跳过 3 条重复”，并通过 `taskRunId` 关联。

### 与 ArticleVersion

文章版本仍保存正文版本。操作日志记录“谁触发了保存/生成/恢复”，并通过 `metadata.versionId` 关联。

## 错误处理

1. 日志写入失败不得影响主流程。
2. `OperationLogsService.record()` 内部捕获异常并仅打印服务端日志。
3. 查询日志接口失败按现有全局异常结构返回。
4. 详情查询不存在返回 `NotFoundException`。

## 性能与存储

第一阶段预计本地单用户使用，MySQL 表即可满足。索引重点覆盖：

- 时间倒序查询：`createdAt`
- 模块动作筛选：`module, action`
- 对象追踪：`targetType, targetId`
- 链路追踪：`requestId, correlationId`

列表查询默认 `pageSize=20`，最大 `100`。

## 测试要求

后端：

- DTO 校验测试。
- `OperationLogsService.record()` 脱敏测试。
- 列表查询筛选测试。
- 详情不存在测试。
- 日志写入失败不抛出到业务调用方测试。

前端：

- 标签映射工具测试。
- 查询参数构造测试。
- JSON 展示组件快照或工具测试。

回归：

- `cd apps/api && npx jest`
- `cd apps/api && npx nest build`
- `npm run test --workspace @vibe-scribe/web`
- `npm run build --workspace @vibe-scribe/web`

## 验收标准

1. 新增“日志管理”侧边栏入口和页面。
2. 核心业务操作成功后能在日志列表看到记录。
3. AI 生成、推荐刷新、定时任务运行可通过关联 ID 追踪到专用记录。
4. 模型 API Key 等敏感字段不会出现在日志表中。
5. 删除/归档/失败等关键动作可按模块、动作、结果筛选。
6. 日志写入失败不影响创建、更新、删除等主业务流程。
