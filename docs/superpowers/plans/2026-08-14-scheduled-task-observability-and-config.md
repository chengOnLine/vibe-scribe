# 定时任务配置与日志可观测性 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让三个热点定时任务均可配置，并修复任务时间显示、操作日志耗时、HTTP 上下文和 `taskRunId` 关联缺失。

**Architecture:** 由 `ScheduledTasksService` 统一解析参数、生成运行 ID 并建立 AsyncLocalStorage 任务上下文；`OperationLogsService` 从任务或 HTTP 请求上下文补齐适用字段。任务参数继续存放在现有 JSON 列中，前端通过扩展后的 `paramsMeta` 通用渲染配置控件。

**Tech Stack:** NestJS、Prisma、Node.js AsyncLocalStorage、cron、Jest、Vue 3、TypeScript、Naive UI、Vitest。

---

## File Structure

### API context and logging

- Create: `apps/api/src/modules/operation-logs/operation-context.service.ts`
  - 保存 HTTP 请求和定时任务异步上下文。
- Create: `apps/api/src/modules/operation-logs/operation-context.middleware.ts`
  - 为 HTTP 请求建立真实请求上下文。
- Create: `apps/api/src/modules/operation-logs/operation-context.service.spec.ts`
  - 验证上下文隔离、嵌套合并和异步传播。
- Modify: `apps/api/src/modules/operation-logs/operation-logs.module.ts`
  - 注册全局上下文与 middleware。
- Modify: `apps/api/src/modules/operation-logs/operation-logs.service.ts`
  - 自动补齐上下文与耗时。
- Modify: `apps/api/src/modules/operation-logs/operation-logs.service.spec.ts`
  - 验证任务/HTTP 上下文及显式字段优先级。

### Scheduled tasks

- Modify: `apps/api/src/modules/scheduled-tasks/task.interface.ts`
  - 增加 number 参数元数据、参数归一化和带参数运行接口。
- Modify: `apps/api/src/modules/scheduled-tasks/dto/update-task-config.dto.ts`
  - 接受通用参数对象，由任务进行强类型校验。
- Modify: `apps/api/src/modules/scheduled-tasks/scheduled-tasks.service.ts`
  - 校验 cron、统一参数解析、运行 ID、上下文与耗时。
- Modify: `apps/api/src/modules/scheduled-tasks/scheduled-tasks.service.spec.ts`
  - 覆盖配置校验和运行关联。
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/hotspot-retention.task.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/hotspot-retention.task.spec.ts`
  - 配置保留天数。
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/heat-refresh.task.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/heat-refresh.task.spec.ts`
  - 配置信源范围。
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/hotspot-collect.task.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/hotspot-collect.task.spec.ts`
  - 改为消费调度层参数。

### Hotspot collection result

- Modify: `apps/api/src/modules/hotspots/hotspots.service.ts`
  - 记录采集耗时和失败信源，区分部分成功/全部失败。
- Modify: `apps/api/src/modules/hotspots/hotspots.service.spec.ts`
  - 覆盖失败信源结果与日志。

### Web

- Create: `apps/web/src/utils/scheduledTask.ts`
  - 本地时间与“不适用”展示函数。
- Create: `apps/web/src/utils/scheduledTask.spec.ts`
  - 覆盖时间转换和字段展示。
- Modify: `apps/web/src/services/scheduled-task.api.ts`
  - 增加 number 参数元数据和通用参数载荷。
- Modify: `apps/web/src/pages/ScheduledTaskPage.vue`
  - 三任务配置、数值控件和本地时间。
- Modify: `apps/web/src/pages/OperationLogPage.vue`
  - 非 HTTP 日志显示“不适用”。

## Task 1: Add asynchronous operation context

**Files:**

- Create: `apps/api/src/modules/operation-logs/operation-context.service.spec.ts`
- Create: `apps/api/src/modules/operation-logs/operation-context.service.ts`

- [ ] **Step 1: Write the failing context tests**

Create tests that express the desired API:

```ts
import { OperationContextService } from './operation-context.service'

describe('OperationContextService', () => {
  const context = new OperationContextService()

  it('propagates HTTP context across await', async () => {
    await context.run(
      { requestId: 'req-1', method: 'POST', requestStartedAtMs: 100 },
      async () => {
        await Promise.resolve()
        expect(context.get()).toMatchObject({ requestId: 'req-1', method: 'POST' })
      },
    )
  })

  it('merges nested task context without losing request fields', async () => {
    await context.run({ requestId: 'req-1', path: '/api/tasks/x/run' }, async () => {
      await context.run(
        { taskRunId: 'run-1', taskKey: 'x', taskStartedAtMs: 200 },
        async () => {
          expect(context.get()).toMatchObject({
            requestId: 'req-1',
            path: '/api/tasks/x/run',
            taskRunId: 'run-1',
          })
        },
      )
    })
  })

  it('does not leak context after callback', async () => {
    await context.run({ requestId: 'req-1' }, async () => undefined)
    expect(context.get()).toBeUndefined()
  })
})
```

- [ ] **Step 2: Run the test and verify RED**

Run:

```powershell
cd apps/api
npx jest src/modules/operation-logs/operation-context.service.spec.ts
```

Expected: FAIL because `operation-context.service.ts` does not exist.

- [ ] **Step 3: Implement the context service**

Create the following focused service:

```ts
import { Injectable } from '@nestjs/common'
import { AsyncLocalStorage } from 'node:async_hooks'

export interface OperationContext {
  requestId?: string
  method?: string
  path?: string
  ip?: string
  userAgent?: string
  requestStartedAtMs?: number
  taskRunId?: string
  taskKey?: string
  taskStartedAtMs?: number
}

@Injectable()
export class OperationContextService {
  private readonly storage = new AsyncLocalStorage<OperationContext>()

  get(): OperationContext | undefined {
    return this.storage.getStore()
  }

  run<T>(values: OperationContext, callback: () => T): T {
    return this.storage.run({ ...this.get(), ...values }, callback)
  }
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run the command from Step 2. Expected: all three tests PASS.

- [ ] **Step 5: Commit**

```powershell
git add apps/api/src/modules/operation-logs/operation-context.service.ts apps/api/src/modules/operation-logs/operation-context.service.spec.ts
git commit -m "feat(日志): add asynchronous operation context" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 2: Populate HTTP context and operation-log duration

**Files:**

- Create: `apps/api/src/modules/operation-logs/operation-context.middleware.ts`
- Modify: `apps/api/src/modules/operation-logs/operation-logs.module.ts`
- Modify: `apps/api/src/modules/operation-logs/operation-logs.service.ts`
- Modify: `apps/api/src/modules/operation-logs/operation-logs.service.spec.ts`

- [ ] **Step 1: Write failing service tests**

Extend the service test setup with a real `OperationContextService`, then add:

```ts
it('fills HTTP context and elapsed time when fields are omitted', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(125)
  prisma.operationLog.create.mockResolvedValue({ id: 'log-1' })

  await context.run(
    {
      requestId: 'req-1', method: 'POST', path: '/api/hotspots/collect',
      ip: '127.0.0.1', userAgent: 'jest', requestStartedAtMs: 100,
    },
    () => service.record({
      actorType: OperationActorType.User,
      module: 'hotspots', action: 'collect_hotspots', summary: '采集热点',
    }),
  )

  expect(prisma.operationLog.create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      requestId: 'req-1', method: 'POST', path: '/api/hotspots/collect',
      ip: '127.0.0.1', userAgent: 'jest', durationMs: 25,
    }),
  })
})

it('prefers explicit fields and task duration over request duration', async () => {
  jest.spyOn(Date, 'now').mockReturnValue(260)
  prisma.operationLog.create.mockResolvedValue({ id: 'log-1' })

  await context.run(
    { requestId: 'req-1', requestStartedAtMs: 100, taskRunId: 'run-1', taskStartedAtMs: 200 },
    () => service.record({
      actorType: OperationActorType.ScheduledTask,
      module: 'scheduled_tasks', action: 'run_task', summary: '执行任务',
      requestId: 'explicit', durationMs: 12,
    }),
  )

  expect(prisma.operationLog.create).toHaveBeenCalledWith({
    data: expect.objectContaining({ requestId: 'explicit', taskRunId: 'run-1', durationMs: 12 }),
  })
})
```

Restore the `Date.now` spy in `afterEach`.

- [ ] **Step 2: Run the service tests and verify RED**

```powershell
cd apps/api
npx jest src/modules/operation-logs/operation-logs.service.spec.ts
```

Expected: FAIL because the service neither injects nor reads context.

- [ ] **Step 3: Implement context fallback in `record()`**

Inject `OperationContextService` and derive fields once:

```ts
const context = this.context.get()
const inferredDuration = context?.taskStartedAtMs !== undefined
  ? Date.now() - context.taskStartedAtMs
  : context?.requestStartedAtMs !== undefined
    ? Date.now() - context.requestStartedAtMs
    : null
```

Use `input.field ?? context?.field ?? null` for request fields and `taskRunId`. Use `input.durationMs ?? inferredDuration` for duration. Do not synthesize `traceId` or `correlationId`.

- [ ] **Step 4: Add and register HTTP middleware**

Create middleware using `randomUUID()` and the first `x-request-id` header value when it is a non-empty string no longer than 64 characters:

```ts
@Injectable()
export class OperationContextMiddleware implements NestMiddleware {
  constructor(private readonly context: OperationContextService) {}

  use(req: Request, _res: Response, next: NextFunction): void {
    const incoming = req.header('x-request-id')?.trim()
    this.context.run({
      requestId: incoming && incoming.length <= 64 ? incoming : randomUUID(),
      method: req.method,
      path: req.originalUrl,
      ip: req.ip,
      userAgent: req.header('user-agent'),
      requestStartedAtMs: Date.now(),
    }, next)
  }
}
```

Make `OperationLogsModule` global, provide/export the context service, and implement `NestModule.configure()` with `consumer.apply(OperationContextMiddleware).forRoutes('*')`.

- [ ] **Step 5: Run context and operation-log tests**

```powershell
cd apps/api
npx jest src/modules/operation-logs/operation-context.service.spec.ts src/modules/operation-logs/operation-logs.service.spec.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add apps/api/src/modules/operation-logs
git commit -m "feat(日志): populate request context and duration" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 3: Generalize and validate scheduled-task parameters

**Files:**

- Modify: `apps/api/src/modules/scheduled-tasks/task.interface.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/dto/update-task-config.dto.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/scheduled-tasks.service.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/scheduled-tasks.service.spec.ts`

- [ ] **Step 1: Write failing scheduler tests**

Update test tasks to implement `normalizeParams` and `run(params)`, then add tests that assert:

```ts
it('rejects a five-part but unparseable cron expression', async () => {
  prisma.scheduledTaskConfig.findUnique.mockResolvedValue(null)
  await expect(service.updateConfig('a.task', { cron: '99 99 * * *' }))
    .rejects.toBeInstanceOf(BadRequestException)
  expect(prisma.scheduledTaskConfig.upsert).not.toHaveBeenCalled()
})

it('normalizes task-specific params before saving', async () => {
  prisma.scheduledTaskConfig.findUnique.mockResolvedValue(null)
  prisma.scheduledTaskConfig.upsert.mockResolvedValue({
    taskKey: 'a.task', cron: null, enabled: true, params: { count: 7 },
  })
  prisma.scheduledTaskConfig.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
    taskKey: 'a.task', cron: null, enabled: true, params: { count: 7 },
  })

  await service.updateConfig('a.task', { params: { count: 7 } })
  expect(taskA.normalizeParams).toHaveBeenCalledWith({ count: 7 })
  expect(prisma.scheduledTaskConfig.upsert).toHaveBeenCalledWith(
    expect.objectContaining({ update: expect.objectContaining({ params: { count: 7 } }) }),
  )
})
```

- [ ] **Step 2: Run scheduler tests and verify RED**

```powershell
cd apps/api
npx jest src/modules/scheduled-tasks/scheduled-tasks.service.spec.ts
```

Expected: FAIL because cron is not parsed and task-specific normalization does not exist.

- [ ] **Step 3: Extend task contracts**

Change metadata and execution contracts to:

```ts
export interface TaskParamMeta {
  key: string
  label: string
  type: 'multiSource' | 'text' | 'boolean' | 'number'
  min?: number
  max?: number
}

export interface ScheduledTask {
  // existing identity/schedule fields remain
  readonly paramsMeta?: TaskParamMeta[]
  normalizeParams(params: unknown): Record<string, unknown>
  run(params: Record<string, unknown>): Promise<TaskRunResult>
}
```

Replace nested `CollectTaskParamsDto` with `params?: Record<string, unknown>` decorated only with `@IsOptional()` and `@IsObject()`. Task implementations own key-specific validation.

- [ ] **Step 4: Validate cron and normalize params in the scheduler**

Add a helper that constructs a stopped `CronJob` and converts parser errors to `BadRequestException('cron 表达式无法解析')`. In `updateConfig`, call `task.normalizeParams(dto.params)` before the upsert. In effective config and execution, normalize stored params so defaults are always explicit.

- [ ] **Step 5: Run scheduler tests and verify GREEN**

Run the command from Step 2. Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add apps/api/src/modules/scheduled-tasks/task.interface.ts apps/api/src/modules/scheduled-tasks/dto/update-task-config.dto.ts apps/api/src/modules/scheduled-tasks/scheduled-tasks.service.ts apps/api/src/modules/scheduled-tasks/scheduled-tasks.service.spec.ts
git commit -m "feat(定时任务): validate generic task parameters" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 4: Make all hotspot tasks configurable

**Files:**

- Modify: `apps/api/src/modules/scheduled-tasks/tasks/hotspot-retention.task.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/hotspot-retention.task.spec.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/heat-refresh.task.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/heat-refresh.task.spec.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/hotspot-collect.task.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/hotspot-collect.task.spec.ts`

- [ ] **Step 1: Write failing retention tests**

Add tests for metadata, configured value, environment fallback, and bounds:

```ts
expect(task.paramsMeta).toEqual([
  { key: 'retentionDays', label: '保留天数', type: 'number', min: 1, max: 3650 },
])
expect(task.normalizeParams({ retentionDays: 7 })).toEqual({ retentionDays: 7 })
expect(() => task.normalizeParams({ retentionDays: 0 })).toThrow(BadRequestException)
await task.run({ retentionDays: 7 })
```

Assert the deletion cutoff is approximately seven days before `Date.now()` and the returned `params` equals `{ retentionDays: 7 }`.

- [ ] **Step 2: Write failing heat-refresh tests**

```ts
expect(task.paramsMeta).toEqual([
  { key: 'sourceIds', label: '信源', type: 'multiSource' },
])
expect(task.normalizeParams({ sourceIds: ['s1'] })).toEqual({ sourceIds: ['s1'] })
await task.run({ sourceIds: ['s1'] })
expect(hotspots.collect).toHaveBeenCalledWith(
  { sourceIds: ['s1'] },
  { skipEnrich: true, actorType: OperationActorType.ScheduledTask },
)
```

Also assert non-string members cause `BadRequestException`.

- [ ] **Step 3: Write failing hotspot-collect tests**

Remove the Prisma configuration mock from the task and call:

```ts
const normalized = task.normalizeParams({
  sourceIds: ['s1'], keyword: ' AI ', skipEnrich: true,
})
expect(normalized).toEqual({ sourceIds: ['s1'], keyword: 'AI', skipEnrich: true })
await task.run(normalized)
```

Assert `HotspotsService.collect()` receives those values without querying `scheduledTaskConfig`.

- [ ] **Step 4: Run all three task specs and verify RED**

```powershell
cd apps/api
npx jest src/modules/scheduled-tasks/tasks/hotspot-retention.task.spec.ts src/modules/scheduled-tasks/tasks/heat-refresh.task.spec.ts src/modules/scheduled-tasks/tasks/hotspot-collect.task.spec.ts
```

Expected: FAIL because the current tasks lack parameter normalization and parameterized `run()`.

- [ ] **Step 5: Implement the three task parameter contracts**

Use `BadRequestException` for invalid values. Retention defaults in this order: stored parameter, `HOTSPOT_RETENTION_DAYS`, `30`. Heat refresh defaults to `sourceIds: []`. Hotspot collect defaults to `sourceIds: []`, absent keyword, and `skipEnrich: false`. Return actual parameters in every `TaskRunResult`.

Update `createTasks()` so `HotspotCollectTask` no longer receives `PrismaService`; it should only receive `HotspotsService`.

- [ ] **Step 6: Run task specs and verify GREEN**

Run the command from Step 4. Expected: PASS.

- [ ] **Step 7: Commit**

```powershell
git add apps/api/src/modules/scheduled-tasks/tasks apps/api/src/modules/scheduled-tasks/scheduled-tasks.module.ts
git commit -m "feat(定时任务): configure retention and heat refresh" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 5: Link task runs and operation logs

**Files:**

- Modify: `apps/api/src/modules/scheduled-tasks/scheduled-tasks.service.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/scheduled-tasks.service.spec.ts`

- [ ] **Step 1: Write failing run-context tests**

Inject a real `OperationContextService` and fix time/UUID using spies. Assert:

```ts
expect(taskC.run).toHaveBeenCalledWith({ sourceIds: ['s1'], keyword: 'AI', skipEnrich: true })
expect(prisma.scheduledTaskRun.create).toHaveBeenCalledWith({
  data: expect.objectContaining({
    id: 'run-1', taskKey: 'hotspot.collect',
    startedAt: expect.any(Date), finishedAt: expect.any(Date),
  }),
})
expect(operationLogs.record).toHaveBeenCalledWith(
  expect.objectContaining({ taskRunId: 'run-1', durationMs: 75 }),
)
```

Inside the mocked `task.run`, assert `context.get()?.taskRunId === 'run-1'`. Repeat the ID assertion for the failure path. Assert a reentrant skip does not allocate or persist a run ID.

- [ ] **Step 2: Run the scheduler spec and verify RED**

```powershell
cd apps/api
npx jest src/modules/scheduled-tasks/scheduled-tasks.service.spec.ts
```

Expected: FAIL because the current service gets the ID only after task completion and omits duration.

- [ ] **Step 3: Implement pre-generated run IDs and context**

Import `randomUUID` from `node:crypto`. After the reentry guard, generate the ID and start time, resolve the normalized parameters, then wrap the existing try/catch/finally body:

```ts
return this.operationContext.run(
  { taskRunId: runId, taskKey: key, taskStartedAtMs: startedAt.getTime() },
  async () => {
    const result = await task.run(params)
    // create ScheduledTaskRun with data.id = runId
    // record outer log with durationMs = finishedAt.getTime() - startedAt.getTime()
  },
)
```

Use the same `runId` in success and failure persistence. Preserve the current guarantee that task exceptions become failed history instead of escaping cron callbacks.

- [ ] **Step 4: Run scheduler and operation-context tests**

```powershell
cd apps/api
npx jest src/modules/scheduled-tasks/scheduled-tasks.service.spec.ts src/modules/operation-logs/operation-context.service.spec.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add apps/api/src/modules/scheduled-tasks/scheduled-tasks.service.ts apps/api/src/modules/scheduled-tasks/scheduled-tasks.service.spec.ts
git commit -m "fix(定时任务): link runs to operation logs" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 6: Report hotspot collection duration and partial failures

**Files:**

- Modify: `apps/api/src/modules/hotspots/hotspots.service.ts`
- Modify: `apps/api/src/modules/hotspots/hotspots.service.spec.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/task.interface.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/heat-refresh.task.ts`
- Modify: `apps/api/src/modules/scheduled-tasks/tasks/hotspot-collect.task.ts`

- [ ] **Step 1: Write failing hotspot-service tests**

Mock two enabled sources and collectors so one rejects and one succeeds. Assert:

```ts
expect(result).toMatchObject({
  collectedCount: 1,
  failedSources: [{ id: 'bad-source', name: '失败信源', error: 'network down' }],
  outcome: 'partial_success',
})
expect(operationLogsMock.record).toHaveBeenCalledWith(
  expect.objectContaining({
    result: OperationResult.PartialSuccess,
    durationMs: expect.any(Number),
    metadata: expect.objectContaining({ failedSourceCount: 1 }),
  }),
)
```

Add a second test where every supported source fails and assert `collect()` throws `BadRequestException('所有信源采集失败')` after recording a failed operation log.

- [ ] **Step 2: Run the hotspot spec and verify RED**

```powershell
cd apps/api
npx jest src/modules/hotspots/hotspots.service.spec.ts
```

Expected: FAIL because errors are currently swallowed without result metadata.

- [ ] **Step 3: Implement collection outcome tracking**

Capture `startedAtMs = Date.now()`, accumulate sanitized failure entries containing source ID/name and error message, and set operation result using shared enums. Record `durationMs` explicitly so the value represents collection duration rather than the enclosing HTTP request or task. Throw only when at least one supported collector was attempted and none succeeded.

Extend `TaskRunResult` with optional `outcome?: 'success' | 'partial_success'`. Map a partial hotspot result into task detail text and `outcome`, while the persisted `ScheduledTaskRun.status` remains `success`.

- [ ] **Step 4: Run hotspot and task specs and verify GREEN**

```powershell
cd apps/api
npx jest src/modules/hotspots/hotspots.service.spec.ts src/modules/scheduled-tasks/tasks/heat-refresh.task.spec.ts src/modules/scheduled-tasks/tasks/hotspot-collect.task.spec.ts src/modules/scheduled-tasks/scheduled-tasks.service.spec.ts
```

Expected: PASS, including outer task operation log `partial_success` mapping.

- [ ] **Step 5: Commit**

```powershell
git add apps/api/src/modules/hotspots apps/api/src/modules/scheduled-tasks
git commit -m "fix(热点): report collection duration and source failures" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 7: Fix local time and render all task configuration controls

**Files:**

- Create: `apps/web/src/utils/scheduledTask.spec.ts`
- Create: `apps/web/src/utils/scheduledTask.ts`
- Modify: `apps/web/src/services/scheduled-task.api.ts`
- Modify: `apps/web/src/pages/ScheduledTaskPage.vue`

- [ ] **Step 1: Write failing frontend utility tests**

```ts
import { describe, expect, it } from 'vitest'
import { formatTaskDateTime } from './scheduledTask'

describe('formatTaskDateTime', () => {
  it('formats an ISO instant with local Date components instead of slicing UTC text', () => {
    const iso = '2026-08-14T04:00:11.000Z'
    const d = new Date(iso)
    const expectedHour = String(d.getHours()).padStart(2, '0')
    expect(formatTaskDateTime(iso)).toContain(` ${expectedHour}:`)
    expect(formatTaskDateTime(iso)).not.toBe('2026-08-14 04:00:11')
  })

  it('returns an em dash for missing values', () => {
    expect(formatTaskDateTime()).toBe('—')
  })
})
```

The first assertion assumes the project test environment uses Asia/Shanghai as configured for this workspace.

- [ ] **Step 2: Run the utility test and verify RED**

```powershell
npm run test --workspace @vibe-scribe/web -- src/utils/scheduledTask.spec.ts
```

Expected: FAIL because the utility does not exist.

- [ ] **Step 3: Implement the local formatter**

Create a formatter using `new Date(iso)` and local getters (`getFullYear`, `getMonth`, `getDate`, `getHours`, `getMinutes`, `getSeconds`). Return `—` for absent values and the original string for invalid dates.

- [ ] **Step 4: Extend frontend task contracts**

Change `TaskParamMeta.type` to include `number`, add optional `min`/`max`, and change update payload params to `Record<string, unknown>` so all three task shapes are supported.

- [ ] **Step 5: Render number configuration and use the formatter**

In `ScheduledTaskPage.vue`:

- import `NInputNumber` and `formatTaskDateTime`;
- remove the ISO slicing `fmt()` implementation;
- use the utility for card and run-history timestamps;
- render `NInputNumber` when `m.type === 'number'`, passing `:min="m.min"` and `:max="m.max"`;
- normalize number values with `Number(v)` when saving;
- load sources only if the selected task has a `multiSource` parameter.

- [ ] **Step 6: Run the frontend test and build**

```powershell
npm run test --workspace @vibe-scribe/web -- src/utils/scheduledTask.spec.ts
npm run build --workspace @vibe-scribe/web
```

Expected: test PASS and build succeeds.

- [ ] **Step 7: Commit**

```powershell
git add apps/web/src/utils/scheduledTask.ts apps/web/src/utils/scheduledTask.spec.ts apps/web/src/services/scheduled-task.api.ts apps/web/src/pages/ScheduledTaskPage.vue
git commit -m "feat(定时任务): configure all hotspot jobs" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 8: Distinguish non-HTTP context from missing values

**Files:**

- Modify: `apps/web/src/utils/scheduledTask.ts`
- Modify: `apps/web/src/utils/scheduledTask.spec.ts`
- Modify: `apps/web/src/pages/OperationLogPage.vue`

- [ ] **Step 1: Write failing display tests**

```ts
import { requestContextValue } from './scheduledTask'

expect(requestContextValue('scheduled_task', null)).toBe('不适用')
expect(requestContextValue('system', null)).toBe('不适用')
expect(requestContextValue('user', null)).toBe('—')
expect(requestContextValue('user', 'POST')).toBe('POST')
```

- [ ] **Step 2: Run the utility test and verify RED**

Run the Task 7 test command. Expected: FAIL because `requestContextValue` does not exist.

- [ ] **Step 3: Implement and apply the display helper**

Implement:

```ts
export function requestContextValue(
  actorType: OperationActorType,
  value?: string | null,
): string {
  if (value) return value
  return actorType === OperationActorType.User ? '—' : '不适用'
}
```

Use it for Method、Path、IP and User-Agent in `OperationLogPage.vue`. Keep relation IDs as `—` because applicability cannot be inferred from actor type.

- [ ] **Step 4: Run frontend tests and build**

```powershell
npm run test --workspace @vibe-scribe/web
npm run build --workspace @vibe-scribe/web
```

Expected: all web tests PASS and build succeeds.

- [ ] **Step 5: Commit**

```powershell
git add apps/web/src/utils/scheduledTask.ts apps/web/src/utils/scheduledTask.spec.ts apps/web/src/pages/OperationLogPage.vue
git commit -m "fix(日志): distinguish non-http context" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 9: Full verification and API smoke test

**Files:**

- Modify only files required by verification failures attributable to this work.

- [ ] **Step 1: Build shared contracts**

```powershell
npm run build --workspace @vibe-scribe/shared
```

Expected: succeeds.

- [ ] **Step 2: Run all API tests**

```powershell
cd apps/api
npx jest
```

Expected: all suites PASS with no open-handle warning.

- [ ] **Step 3: Build the API**

```powershell
cd apps/api
npx nest build
```

Expected: succeeds.

- [ ] **Step 4: Run all web tests and build**

```powershell
npm run test --workspace @vibe-scribe/web
npm run build --workspace @vibe-scribe/web
```

Expected: all tests PASS and Vite build succeeds.

- [ ] **Step 5: Smoke-test configuration and execution APIs**

With the API on port 3100, verify:

```powershell
Invoke-RestMethod http://localhost:3100/api/scheduled-tasks
Invoke-RestMethod -Method Put -ContentType 'application/json' -Body '{"cron":"0 */6 * * *","enabled":true,"params":{"sourceIds":[]}}' http://localhost:3100/api/scheduled-tasks/heat.refresh/config
Invoke-RestMethod -Method Put -ContentType 'application/json' -Body '{"cron":"0 3 * * *","enabled":true,"params":{"retentionDays":30}}' http://localhost:3100/api/scheduled-tasks/hotspot.retention/config
Invoke-RestMethod -Method Post http://localhost:3100/api/scheduled-tasks/heat.refresh/run
```

Expected: both configs round-trip with normalized parameters; the run returns a `runId`, duration-bearing operation logs share that ID, and recent runs include the same execution.

- [ ] **Step 6: Check the database evidence**

Query the newest `ScheduledTaskRun` and its operation logs through Prisma or the existing APIs. Confirm:

- matching `taskRunId` values;
- non-null `durationMs` on new task and collection logs;
- `startedAt`/`finishedAt` represent the actual instant;
- cron-triggered logs keep HTTP fields null.

- [ ] **Step 7: Commit verification-only fixes if any**

If verification required changes, stage only those files and commit:

```powershell
git commit -m "fix(定时任务): resolve verification findings" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

If no files changed, do not create an empty commit.

## Self-review

- Spec coverage: all three tasks, cron validation, task-specific parameters, context propagation, durations, partial failure reporting, local time, “不适用” display, regression tests, builds and smoke testing are mapped to tasks.
- Placeholder scan: no TBD/TODO or deferred implementation steps remain.
- Type consistency: `normalizeParams(params)`, `run(params)`, `TaskParamMeta.type = 'number'`, `taskRunId`, `taskStartedAtMs` and `outcome = 'partial_success'` use the same names across backend, frontend and tests.
- Database compatibility: no Prisma schema change is planned; partial success remains a log result and a descriptive successful run history.
