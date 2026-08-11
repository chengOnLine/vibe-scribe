# 日志管理模块 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增日志管理模块，细粒度记录系统操作行为，并提供可查询、可查看详情的前后端页面。

**Architecture:** 使用独立 `operation-logs` 后端模块承载审计日志写入与查询；业务模块通过 `OperationLogsService.record()` 显式记录关键行为；前端新增日志管理页面读取 `/api/operation-logs`。AI、定时任务、文章版本等已有专用记录不合并，只通过关联 ID 连接。

**Tech Stack:** NestJS + Prisma + MySQL；Vue 3 + TypeScript + Naive UI；shared 包提供枚举和类型；Jest/Vitest 负责测试。

---

## File Structure

### Shared

- Modify: `packages/shared/src/enums.ts`
  - 新增 `OperationActorType`、`OperationResult`、中文标签。
- Create: `packages/shared/src/types/operation-log.ts`
  - 定义列表项、详情、查询参数、facets 类型。
- Modify: `packages/shared/src/index.ts`
  - 导出 operation log 类型。

### Database

- Modify: `apps/api/prisma/schema.prisma`
  - 新增 `OperationActorType`、`OperationResult` enum。
  - 新增 `OperationLog` model。
- Create: `apps/api/prisma/migrations/<timestamp>_add_operation_logs/migration.sql`
  - 由 `npx prisma migrate dev --name add_operation_logs` 生成。

### API

- Create: `apps/api/src/modules/operation-logs/operation-logs.module.ts`
- Create: `apps/api/src/modules/operation-logs/operation-logs.controller.ts`
- Create: `apps/api/src/modules/operation-logs/operation-logs.service.ts`
- Create: `apps/api/src/modules/operation-logs/operation-logs.service.spec.ts`
- Create: `apps/api/src/modules/operation-logs/dto/operation-log-query.dto.ts`
- Create: `apps/api/src/modules/operation-logs/operation-log-sanitizer.ts`
- Create: `apps/api/src/modules/operation-logs/operation-log-sanitizer.spec.ts`
- Modify: `apps/api/src/app.module.ts`
  - 注册 `OperationLogsModule`。

### Business instrumentation

首批接入这些文件：

- Modify: `apps/api/src/modules/materials/materials.service.ts`
- Modify: `apps/api/src/modules/articles/articles.service.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.ts`
- Modify: `apps/api/src/modules/hotspots/hotspots.service.ts`
- Modify: `apps/api/src/modules/dashboard/dashboard.service.ts`
- Modify: `apps/api/src/modules/models/models.service.ts`
- Modify: `apps/api/src/modules/content-strategies/content-strategies.service.ts`
- Modify: `apps/api/src/modules/styles/styles.service.ts`
- Modify: `apps/api/src/modules/sources/sources.service.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/scheduled-tasks.service.ts`

### Web

- Create: `apps/web/src/services/operation-log.api.ts`
- Create: `apps/web/src/utils/operationLog.ts`
- Create: `apps/web/src/utils/operationLog.spec.ts`
- Create: `apps/web/src/pages/OperationLogPage.vue`
- Modify: `apps/web/src/router/index.ts`
- Modify: `apps/web/src/layouts/MainLayout.vue`

---

## Task 1: Add shared operation log contracts

**Files:**

- Modify: `packages/shared/src/enums.ts`
- Create: `packages/shared/src/types/operation-log.ts`
- Modify: `packages/shared/src/index.ts`

- [ ] **Step 1: Add enum constants**

Add to `packages/shared/src/enums.ts`:

```ts
export const OperationActorType = {
  User: 'user',
  System: 'system',
  Ai: 'ai',
  ScheduledTask: 'scheduled_task',
} as const
export type OperationActorType =
  (typeof OperationActorType)[keyof typeof OperationActorType]

export const OperationResult = {
  Success: 'success',
  Failed: 'failed',
  PartialSuccess: 'partial_success',
} as const
export type OperationResult =
  (typeof OperationResult)[keyof typeof OperationResult]

export const OPERATION_ACTOR_TYPE_LABELS: Record<OperationActorType, string> = {
  [OperationActorType.User]: '用户',
  [OperationActorType.System]: '系统',
  [OperationActorType.Ai]: 'AI',
  [OperationActorType.ScheduledTask]: '定时任务',
}

export const OPERATION_RESULT_LABELS: Record<OperationResult, string> = {
  [OperationResult.Success]: '成功',
  [OperationResult.Failed]: '失败',
  [OperationResult.PartialSuccess]: '部分成功',
}
```

- [ ] **Step 2: Create operation log shared types**

Create `packages/shared/src/types/operation-log.ts`:

```ts
import type { OperationActorType, OperationResult } from '../enums'

export interface OperationLogListItem {
  id: string
  actorType: OperationActorType
  actorId?: string | null
  actorName?: string | null
  module: string
  action: string
  result: OperationResult
  targetType?: string | null
  targetId?: string | null
  targetTitle?: string | null
  summary: string
  durationMs?: number | null
  createdAt: string
}

export interface OperationLogDetail extends OperationLogListItem {
  detail?: unknown
  diff?: unknown
  metadata?: unknown
  requestId?: string | null
  correlationId?: string | null
  traceId?: string | null
  taskRunId?: string | null
  method?: string | null
  path?: string | null
  ip?: string | null
  userAgent?: string | null
  errorCode?: string | null
  errorMessage?: string | null
}

export interface OperationLogQuery {
  page?: number
  pageSize?: number
  keyword?: string
  module?: string
  action?: string
  result?: OperationResult
  actorType?: OperationActorType
  targetType?: string
  targetId?: string
  dateFrom?: string
  dateTo?: string
}

export interface OperationLogFacets {
  modules: { value: string; label: string }[]
  actions: { value: string; label: string; module?: string }[]
  results: { value: OperationResult; label: string }[]
  actorTypes: { value: OperationActorType; label: string }[]
}
```

- [ ] **Step 3: Export types**

Add to `packages/shared/src/index.ts`:

```ts
export * from './types/operation-log'
```

- [ ] **Step 4: Build shared**

Run:

```bash
npm run build --workspace @vibe-scribe/shared
```

Expected: shared build succeeds.

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/enums.ts packages/shared/src/types/operation-log.ts packages/shared/src/index.ts
git commit -m "feat(shared): add operation log contracts" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 2: Add database schema and migration

**Files:**

- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/<timestamp>_add_operation_logs/migration.sql`

- [ ] **Step 1: Add Prisma enums**

Add to `apps/api/prisma/schema.prisma`:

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

- [ ] **Step 2: Add OperationLog model**

Add to `apps/api/prisma/schema.prisma`:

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

- [ ] **Step 3: Generate migration**

If API dev server is running, stop it first to avoid Windows Prisma DLL lock.

Run:

```bash
npm run prisma:migrate --workspace @vibe-scribe/api -- --name add_operation_logs
```

Expected: migration file is created and Prisma Client is regenerated.

- [ ] **Step 4: Build API**

Run:

```bash
cd apps/api && npx nest build
```

Expected: build succeeds.

- [ ] **Step 5: Commit**

```bash
git add apps/api/prisma/schema.prisma apps/api/prisma/migrations
git commit -m "feat(日志): add operation log schema" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 3: Implement sanitizer and service unit tests

**Files:**

- Create: `apps/api/src/modules/operation-logs/operation-log-sanitizer.ts`
- Create: `apps/api/src/modules/operation-logs/operation-log-sanitizer.spec.ts`
- Create: `apps/api/src/modules/operation-logs/operation-logs.service.ts`
- Create: `apps/api/src/modules/operation-logs/operation-logs.service.spec.ts`

- [ ] **Step 1: Write sanitizer tests**

Create `operation-log-sanitizer.spec.ts` with tests for:

- `apiKey` becomes `[REDACTED]`
- nested `authorization` becomes `[REDACTED]`
- `body` longer than 500 chars is truncated
- arrays longer than 20 items are truncated

- [ ] **Step 2: Implement sanitizer**

Create `operation-log-sanitizer.ts` exporting:

```ts
export function sanitizeOperationLogValue(value: unknown): unknown
```

Required behavior:

- recursively sanitize object fields
- redact sensitive keys case-insensitively
- truncate large strings for keys `body`、`content`、`prompt`、`response`
- cap arrays at 20 items
- stop recursion after depth 4

- [ ] **Step 3: Write service tests**

Create `operation-logs.service.spec.ts` covering:

- `record()` writes sanitized payload
- `record()` catches Prisma write errors and does not throw
- `list()` applies filters for module/action/result/date
- `detail()` returns record by id
- `detail()` throws `NotFoundException` when missing

- [ ] **Step 4: Implement service**

Create `operation-logs.service.ts` with:

```ts
async record(input: RecordOperationLogInput): Promise<void>
async list(query: OperationLogQueryDto): Promise<{ items: OperationLogListItem[]; total: number; page: number; pageSize: number }>
async detail(id: string): Promise<OperationLogDetail>
facets(): OperationLogFacets
```

`record()` must not throw to callers.

- [ ] **Step 5: Run focused tests**

```bash
cd apps/api && npx jest src/modules/operation-logs/operation-log-sanitizer.spec.ts src/modules/operation-logs/operation-logs.service.spec.ts
```

Expected: focused tests pass.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/modules/operation-logs
git commit -m "feat(日志): add operation log service" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 4: Add operation log API module

**Files:**

- Create: `apps/api/src/modules/operation-logs/dto/operation-log-query.dto.ts`
- Create: `apps/api/src/modules/operation-logs/operation-logs.controller.ts`
- Create: `apps/api/src/modules/operation-logs/operation-logs.module.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create query DTO**

Create `operation-log-query.dto.ts` with:

- `page`
- `pageSize`
- `keyword`
- `module`
- `action`
- `result`
- `actorType`
- `targetType`
- `targetId`
- `dateFrom`
- `dateTo`

Use `class-validator` decorators and cap `pageSize` at 100.

- [ ] **Step 2: Create controller**

Create endpoints:

```ts
@Get()
list(@Query() query: OperationLogQueryDto)

@Get('facets')
facets()

@Get(':id')
detail(@Param('id') id: string)
```

- [ ] **Step 3: Create module**

`OperationLogsModule` should provide and export `OperationLogsService`.

- [ ] **Step 4: Register module**

Add `OperationLogsModule` to `apps/api/src/app.module.ts`.

- [ ] **Step 5: Build and test**

```bash
cd apps/api && npx jest src/modules/operation-logs/operation-logs.service.spec.ts
cd apps/api && npx nest build
```

Expected: tests and build pass.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/modules/operation-logs apps/api/src/app.module.ts
git commit -m "feat(日志): expose operation log api" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 5: Instrument first batch of business operations

**Files:**

- Modify the service files listed in “Business instrumentation”.
- Update corresponding `*.spec.ts` files.

- [ ] **Step 1: Materials logging**

Record:

- create article material
- create media pack
- update material
- remove/archive material
- cite material

Each log should include:

- `module: 'materials'`
- `targetType: 'material'`
- `targetId`
- `targetTitle`
- `summary`
- `detail.type`
- `detail.sourceType`

- [ ] **Step 2: Articles and workbench logging**

Record:

- create article
- archive
- restore
- delete
- save workbench
- generate draft
- rewrite
- update cover images
- add/remove material references

Use `metadata.versionId` when an `ArticleVersion` is created.

- [ ] **Step 3: Hotspots and dashboard logging**

Record:

- collect hotspots
- enrich hotspot
- cleanup contentless
- convert to materials
- cite to workbench
- refresh recommendations
- start writing from recommendation

For recommendation refresh, include:

- `metadata.generatedCount`
- `metadata.degradedCount`
- `metadata.batchId` when available

- [ ] **Step 4: Config module logging**

Record creates/updates/status changes for:

- content strategies
- styles
- sources
- models
- scheduled task configs

Model logs must never include API key fields.

- [ ] **Step 5: Update tests**

For each touched service spec:

- provide mocked `operationLogs.record`
- assert it is called for successful operations
- assert sensitive model fields are not passed to logs
- keep existing tests passing

- [ ] **Step 6: Run API tests**

```bash
cd apps/api && npx jest
```

Expected: all API tests pass.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/modules
git commit -m "feat(日志): record core business operations" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 6: Add frontend API and utilities

**Files:**

- Create: `apps/web/src/services/operation-log.api.ts`
- Create: `apps/web/src/utils/operationLog.ts`
- Create: `apps/web/src/utils/operationLog.spec.ts`

- [ ] **Step 1: Create API client**

`operation-log.api.ts` should export:

```ts
export const operationLogApi = {
  list: (params: OperationLogQuery) => http.get<PaginatedOperationLogs>('/operation-logs', { params }),
  detail: (id: string) => http.get<OperationLogDetail>(`/operation-logs/${id}`),
  facets: () => http.get<OperationLogFacets>('/operation-logs/facets'),
}
```

Use existing `http` client and shared types.

- [ ] **Step 2: Create UI mapping utilities**

`operationLog.ts` should include:

- module labels
- action labels
- result tag type mapping
- actor tag type mapping
- safe JSON stringify helper

- [ ] **Step 3: Write utility tests**

Cover:

- success/failed/partial result labels
- actor labels
- unknown action fallback returns original action
- JSON helper handles circular input by returning readable fallback

- [ ] **Step 4: Run web focused tests**

```bash
npm run test --workspace @vibe-scribe/web -- src/utils/operationLog.spec.ts
```

Expected: focused tests pass.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/services/operation-log.api.ts apps/web/src/utils/operationLog.ts apps/web/src/utils/operationLog.spec.ts
git commit -m "feat(日志): add frontend operation log utilities" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 7: Add Log Management page

**Files:**

- Create: `apps/web/src/pages/OperationLogPage.vue`
- Modify: `apps/web/src/router/index.ts`
- Modify: `apps/web/src/layouts/MainLayout.vue`

- [ ] **Step 1: Create page layout**

Use `MainLayout` + `ModuleHeader`.

Page structure:

- filter toolbar
- log table/list
- pagination bar
- detail modal

- [ ] **Step 2: Add filters**

Filters:

- keyword
- module
- action
- result
- actor type
- date from/date to

Changing filters resets page to 1.

- [ ] **Step 3: Add list table**

Columns:

- createdAt
- module
- action
- result
- actor
- target
- summary
- durationMs
- detail button

- [ ] **Step 4: Add detail modal**

Sections:

- basic info
- request context
- target
- diff JSON
- detail JSON
- metadata JSON
- error
- relation IDs

- [ ] **Step 5: Add route and sidebar**

Route:

```ts
{
  path: '/operation-logs',
  component: () => import('@/pages/OperationLogPage.vue'),
}
```

Sidebar label: `日志管理`

- [ ] **Step 6: Build web**

```bash
npm run test --workspace @vibe-scribe/web
npm run build --workspace @vibe-scribe/web
```

Expected: tests and build pass.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/pages/OperationLogPage.vue apps/web/src/router/index.ts apps/web/src/layouts/MainLayout.vue
git commit -m "feat(日志): add operation log page" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 8: Final verification

**Files:**

- No new files expected unless fixing test issues.

- [ ] **Step 1: Run shared build**

```bash
npm run build --workspace @vibe-scribe/shared
```

- [ ] **Step 2: Run API tests**

```bash
cd apps/api && npx jest
```

- [ ] **Step 3: Run API build**

```bash
cd apps/api && npx nest build
```

- [ ] **Step 4: Run web tests**

```bash
npm run test --workspace @vibe-scribe/web
```

- [ ] **Step 5: Run web build**

```bash
npm run build --workspace @vibe-scribe/web
```

- [ ] **Step 6: Manual smoke test**

Start API and web, then verify:

1. Create a material.
2. Open “日志管理”.
3. Confirm a `materials / create_material / success` log appears.
4. Open detail and confirm sensitive fields are absent.
5. Refresh homepage recommendations.
6. Confirm `dashboard / refresh_recommendations` log appears.
7. Trigger a model test failure with invalid config.
8. Confirm failed log appears without API key.

- [ ] **Step 7: Commit final fixes**

If smoke test reveals fixes:

```bash
git add <changed-files>
git commit -m "fix(日志): polish operation log module" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Self-review checklist

- Spec coverage: plan covers schema, service, API, business instrumentation, frontend page, tests, verification.
- Sensitive data: model API keys and request secrets must be sanitized before persistence.
- Failure isolation: `OperationLogsService.record()` must catch write errors.
- No implementation should occur before the user explicitly approves moving from documentation to development.
