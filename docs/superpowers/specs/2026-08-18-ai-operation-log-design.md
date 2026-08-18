# AI 模型调用日志接入设计规格

> 日期：2026-08-18
> 状态：设计稿
> 范围：AI 生成初稿、改写、素材摘要、热点补全、创作角度推荐的模型接口调用，统一记录「请求 + 响应」到日志管理（operation-logs）

## 背景

日志管理模块（`operation-logs`）已完整上线：`OperationLog` 表、`OperationLogsService.record()`、`OperationLogSanitizer`（脱敏 + 大字段截断）、前端日志管理页面。

`AIService.callModelText` 内已内置模型调用日志写入（`recordModelCall`），成功/失败都会记录脱敏后的请求头、请求体、提示词、响应体、耗时、错误码，但**只有传入 `logContext` 的调用点才会落日志**。现状：

| AI 操作 | 入口方法 | 是否传入 logContext | 模型请求/响应日志 |
| --- | --- | --- | --- |
| 创作角度推荐 | `recommendStructuredOpportunities` | ✅ 已接入（action: recommend_opportunities） | ✅ 有（含测试） |
| 生成初稿 | `generateArticle` → `callModel` | ❌ 未传 | ❌ 无 |
| 文章改写 | `rewriteArticle` | ❌ 未传 | ❌ 无 |
| 素材摘要 | `summarizeMaterial` | ❌ 未传 | ❌ 无 |
| 热点补全 | `enrichHotspot` | ❌ 未传 | ❌ 无 |

即：除推荐角度外，其余 4 类 AI 调用目前**不会记录模型接口请求与响应**。

另有一处现存隐患：`OperationLogSanitizer` 的大字段截断只覆盖 `body/content/prompt/response` 四个 key，而 `ai.service` 写入 detail 用的是 `requestContent` / `payloadText` / `bodyText`——**这三个 key 不会被 500 字符截断**，提示词全文与整篇模型响应正文会原样入库，与设计文档「大字段只保留 500 字符摘要」的约定相悖。

## 目标

1. 全部 AI 操作（初稿 / 改写 / 摘要 / 热点补全 / 推荐角度）的真实模型调用，都记录请求与响应到日志管理。
2. 无可用模型或全部调用失败降级为 mock 时，也写一条 `partial_success` 日志（不含请求/响应体），便于排查「为什么没有真实调用」。
3. 大字段（提示词、请求体、响应体）按既有约定截断到 500 字符，敏感 key（API Key / Authorization）保持脱敏。
4. 日志写入失败不影响主流程（`record()` 已 try/catch，写库失败仅记 logger.error）。

## 非目标

1. 不合并 `GenerationTrace`：两者保持独立，操作日志通过 `traceId` 关联（现有机制不变）。
2. 不改动前端页面：日志管理页已存在，`generate_draft` / `rewrite` / `enrich_hotspot` / `recommend_opportunities` 动作已在筛选目录中。
3. 不改动工作台（workbench）已有的 `generate_draft` 业务日志：它记录文章对象（`targetType: article`），与 AI 层「模型调用」日志互补。
4. 不做日志导出、归档、清理（沿用既有阶段边界）。

## 架构与数据流

复用现有 `recordModelCall` 机制，不新增拦截器/中间件：

```
业务入口（generateArticle / rewriteArticle / summarizeMaterial / enrichHotspot）
  └─ callModelText(model, prompt, maxTokens, logContext)   ← 本次为 4 处补传 logContext
       ├─ fetch 成功 → recordModelCall(Success)   → OperationLogsService.record()
       │                                              module: 'ai', action: logContext.action
       │                                              detail.request / detail.response
       └─ fetch 失败 → recordModelCall(Failed)    → 同上，result=failed + errorCode/errorMessage
降级 mock 分支（无真实模型 / 全部失败）
  └─ recordDegradedLog(...)                        → 新增 partial_success 日志（无请求/响应体）
```

## 组件改动

| 文件 | 改动 |
| --- | --- |
| `apps/api/src/modules/ai/ai.service.ts` | 4 处调用点补传 `logContext`；3 处 mock 降级分支补 `partial_success` 日志 |
| `apps/api/src/modules/operation-logs/operation-log-sanitizer.ts` | `BIG_STRING_KEYS` 增加 `requestcontent` / `payloadtext` / `bodytext`（小写匹配） |
| `apps/api/src/modules/operation-logs/operation-logs.service.ts` | 动作目录补充 `{ value: 'summarize', label: '素材摘要', module: 'ai' }` |

### 1. ai.service.ts：4 处调用点补传 logContext

- **生成初稿** `callModel`（L698）：
  `callModelText(model, this.buildPrompt(ctx), 2000, { action: 'generate_draft' })`
- **文章改写** `rewriteArticle`（L219）：
  `callModelText(candidate, prompt, 4000, { action: 'rewrite' })`
- **素材摘要** `summarizeMaterial`（L250）：
  `callModelText(model, prompt, 300, { action: 'summarize', targetType: 'material', targetId: materialId, targetTitle: material.title })`
- **热点补全** `enrichHotspot`（L460）：
  `callModelText(model, prompt, 400, { action: 'enrich_hotspot', targetType: 'hotspot', targetId: hotspotId, targetTitle: hotspot.title })`

target 语义（沿用 `recordModelCall` 默认）：
- 初稿 / 改写：默认 `targetType: 'ai_model'`、`targetId: model.id`、`targetTitle: model.modelId`——关注「模型调用」本身，不传业务对象。
- 摘要 / 热点补全：显式传业务对象（material / hotspot），便于与业务日志关联。

`recordModelCall` 本身不改：它已写 `summary: AI 模型调用：<modelId>`、`detail.request`（method/url/protocol/model/脱敏 headers/maxTokens/requestContent/payloadText）、`detail.response`（status/statusText/bodyText）、`durationMs`、`errorCode`（`HTTP_<status>` 或 `MODEL_CALL_ERROR`）、`errorMessage`。

### 2. ai.service.ts：mock 降级分支补 partial_success 日志

新增私有方法，三处调用：

```ts
private async recordDegradedLog(input: {
  action: string
  targetType?: string
  targetId?: string | null
  targetTitle?: string | null
  attemptedModelId?: string | null
  reason: string
}) {
  await this.operationLogs.record({
    actorType: OperationActorType.Ai,
    module: 'ai',
    action: input.action,
    result: OperationResult.PartialSuccess,
    targetType: input.targetType ?? 'ai_model',
    targetId: input.targetId ?? input.attemptedModelId ?? null,
    targetTitle: input.targetTitle ?? null,
    summary: `AI 操作降级为规则 mock：${input.reason}`,
    detail: {
      degraded: true,
      reason: input.reason,
      attemptedModelId: input.attemptedModelId ?? null,
    },
  })
}
```

调用点：
- **生成初稿** `generateArticle` 末尾降级分支（`return { ...this.mockGenerate(...), degraded: true }` 之前）：
  `recordDegradedLog({ action: 'generate_draft', attemptedModelId, reason: '无可用真实模型或全部候选模型调用失败' })`
- **素材摘要** `summarizeMaterial`：两处 mock 分支（`catch` 内与 `else` 内）：
  `recordDegradedLog({ action: 'summarize', targetType: 'material', targetId: materialId, targetTitle: material.title, attemptedModelId: model?.id, reason: model ? '真实模型调用失败' : '未配置可用模型' })`
- **热点补全** `enrichHotspot`：两处 mock 分支（`catch` 内与 `else` 内）：
  `recordDegradedLog({ action: 'enrich_hotspot', targetType: 'hotspot', targetId: hotspotId, targetTitle: hotspot.title, attemptedModelId: model?.id, reason: model ? '真实模型调用失败' : '未配置可用模型' })`

注意：真实调用失败时 `recordModelCall` 已写一条 `failed` 日志，mock 降级再补 `partial_success`，两条日志都保留（调用失败 + 降级兜底），信息完整。改写（rewrite）无 mock 分支（失败直接抛错），无需降级日志。

### 3. operation-log-sanitizer.ts：扩展大字段截断 key

```ts
const BIG_STRING_KEYS = new Set([
  'body', 'content', 'prompt', 'response',
  'requestcontent', 'payloadtext', 'bodytext',
])
```

（sanitizer 内部先 `key.toLowerCase()` 再比对，故用小写形式。depth 已达 4 层的值原样返回，`detail.request.*` 深度为 2，不受影响。）

### 4. operation-logs.service.ts：动作目录补充

`OPERATION_LOG_ACTIONS` 增加：

```ts
{ value: 'summarize', label: '素材摘要', module: 'ai' },
```

## 测试（TDD，先红后绿）

### ai.service.spec.ts（新增用例）

1. `generateArticle` 真实模型成功：断言 `operationLogs.record` 被调用，`action: 'generate_draft'`、`result: success`、`detail.request.payloadText` 含提示词、`detail.response.bodyText` 含响应正文、`headers` 中 `x-api-key: '[REDACTED]'`。
2. `generateArticle` 全部候选失败降级 mock：断言最后一条 record 为 `action: 'generate_draft'`、`result: partial_success`、`detail.degraded: true`、`attemptedModelId` 为最后尝试模型；且真实调用失败也各有一条 `failed` 日志。
3. `rewriteArticle` 成功：断言 `action: 'rewrite'`、result success、含 payloadText。
4. `summarizeMaterial` 真实成功：断言 `action: 'summarize'`、`targetType: 'material'`、`targetId: materialId`。
5. `summarizeMaterial` 无可用模型：断言 `partial_success` 降级日志（无 fetch 调用）。
6. `enrichHotspot` 真实成功：断言 `action: 'enrich_hotspot'`、`targetType: 'hotspot'`。
7. `enrichHotspot` 无可用模型：断言 `partial_success` 降级日志。
8. `recommendStructuredOpportunities`：既有「完整推荐请求和响应写入操作日志」用例保持通过（回归）。

### operation-log-sanitizer.spec.ts（新增用例）

- `requestContent` / `payloadText` / `bodyText` 超过 500 字符时截断并追加 `…`。

## 验证

```bash
cd apps/api && npx jest            # AI service + sanitizer 用例全绿
cd apps/api && npx nest build      # 类型检查通过
```

前端无改动，无需 vue-tsc。API 实测（可选）：配置真实模型后调用工作台生成初稿，在 `GET /api/operation-logs?module=ai&action=generate_draft` 看到请求/响应明细。

## 定义完成

- 新增用例覆盖：初稿 / 改写 / 摘要 / 热点补全的真实调用日志 + 降级 mock 日志 + sanitizer 截断。
- `npx jest` 与 `npx nest build` 通过。
- 已提交，提交信息符合规范。
