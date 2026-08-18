# AI 模型调用日志接入 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 全部 AI 操作（生成初稿 / 改写 / 素材摘要 / 热点补全 / 创作角度推荐）的真实模型调用记录「请求 + 响应」到日志管理，降级 mock 时记录 `partial_success` 日志，并修复大字段（requestContent/payloadText/bodyText）未被截断的隐患。

**Architecture:** 复用 `AIService.callModelText` 内已有的 `recordModelCall` 机制（只有传入 `logContext` 才写日志）：为初稿/改写/摘要/热点补全 4 处调用点补传 `logContext`（推荐角度已接入不动）；新增 `recordDegradedLog` 私有方法在降级分支写 `partial_success` 日志；扩展 `OperationLogSanitizer` 大字段截断 key；动作目录补充 `summarize`。设计文档：`docs/superpowers/specs/2026-08-18-ai-operation-log-design.md`。

**Tech Stack:** NestJS + Prisma + MySQL；Jest（TDD，先红后绿）；@vibe-scribe/shared 枚举。

---

## File Structure

- Modify: `apps/api/src/modules/ai/ai.service.ts` — 4 处调用点补传 logContext、新增 `recordDegradedLog`、3 处降级分支调用
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts` — 新增 7 个用例
- Modify: `apps/api/src/modules/operation-logs/operation-log-sanitizer.ts` — `BIG_STRING_KEYS` 增加 3 个 key
- Modify: `apps/api/src/modules/operation-logs/operation-log-sanitizer.spec.ts` — 新增截断用例
- Modify: `apps/api/src/modules/operation-logs/operation-logs.service.ts` — 动作目录补 `summarize`
- Modify: `apps/api/src/modules/operation-logs/operation-logs.service.spec.ts` — facets 用例补断言

---

## Task 1: Sanitizer 大字段截断覆盖 requestContent / payloadText / bodyText

**Files:**
- Modify: `apps/api/src/modules/operation-logs/operation-log-sanitizer.spec.ts`
- Modify: `apps/api/src/modules/operation-logs/operation-log-sanitizer.ts`

- [ ] **Step 1: 写失败测试**

在 `apps/api/src/modules/operation-logs/operation-log-sanitizer.spec.ts` 的 `prompt/response/content 同样截断…` 用例之后追加：

```ts
  it('requestContent/payloadText/bodyText 超过 500 字符时截断并追加省略号', () => {
    const long = 'x'.repeat(600)
    const result = sanitizeOperationLogValue({
      requestContent: long,
      payloadText: long,
      bodyText: long,
    })
    expect(result).toEqual({
      requestContent: `${'x'.repeat(500)}…`,
      payloadText: `${'x'.repeat(500)}…`,
      bodyText: `${'x'.repeat(500)}…`,
    })
  })
```

- [ ] **Step 2: 运行确认失败（红）**

```bash
cd apps/api && npx jest operation-log-sanitizer -t "requestContent"
```

Expected: FAIL —— 三个 key 原样返回 600 字符，未截断。

- [ ] **Step 3: 最小实现（绿）**

修改 `apps/api/src/modules/operation-logs/operation-log-sanitizer.ts`：

```ts
const BIG_STRING_KEYS = new Set([
  'body',
  'content',
  'prompt',
  'response',
  'requestcontent',
  'payloadtext',
  'bodytext',
])
```

（sanitizer 内部先 `key.toLowerCase()` 再比对，故用小写形式。）

- [ ] **Step 4: 运行确认通过（绿）**

```bash
cd apps/api && npx jest operation-log-sanitizer
```

Expected: 全部用例 PASS（新增 1 个 + 既有 10 个）。

- [ ] **Step 5: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/api/src/modules/operation-logs/operation-log-sanitizer.spec.ts apps/api/src/modules/operation-logs/operation-log-sanitizer.ts && git commit -m "fix(operation-logs): 大字段截断覆盖 requestContent/payloadText/bodyText

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 2: 动作目录补充 summarize

**Files:**
- Modify: `apps/api/src/modules/operation-logs/operation-logs.service.ts`
- Modify: `apps/api/src/modules/operation-logs/operation-logs.service.spec.ts`

- [ ] **Step 1: 写失败测试**

在 `apps/api/src/modules/operation-logs/operation-logs.service.spec.ts` 的 `facets 由标签映射与静态目录推导` 用例中，把 `facets.actions` 断言改为：

```ts
    expect(facets.actions).toEqual(
      expect.arrayContaining([
        { value: 'create', label: expect.any(String) },
        { value: 'test_model_connection', label: expect.any(String), module: 'models' },
        { value: 'summarize', label: expect.any(String), module: 'ai' },
      ]),
    )
```

- [ ] **Step 2: 运行确认失败（红）**

```bash
cd apps/api && npx jest operation-logs.service -t "facets"
```

Expected: FAIL —— 目录中不存在 `summarize` 动作。

- [ ] **Step 3: 最小实现（绿）**

在 `apps/api/src/modules/operation-logs/operation-logs.service.ts` 的 `OPERATION_LOG_ACTIONS` 中，`{ value: 'rewrite', label: '改写', module: 'ai' },` 之后插入：

```ts
  { value: 'summarize', label: '素材摘要', module: 'ai' },
```

- [ ] **Step 4: 运行确认通过（绿）**

```bash
cd apps/api && npx jest operation-logs.service
```

Expected: 全部用例 PASS。

- [ ] **Step 5: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/api/src/modules/operation-logs/operation-logs.service.ts apps/api/src/modules/operation-logs/operation-logs.service.spec.ts && git commit -m "feat(operation-logs): 动作目录补充素材摘要 summarize

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 3: 生成初稿接入模型调用日志 + 新增 recordDegradedLog

**Files:**
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Modify: `apps/api/src/modules/ai/ai.service.ts`

- [ ] **Step 1: 写失败测试（成功路径 + 降级路径）**

在 `apps/api/src/modules/ai/ai.service.spec.ts` 的 `describe('rewriteArticle'` 之前（`describe('generateArticle'` 块末尾，`真实模型成功返回时 degraded=false` 用例之后）追加两个用例：

```ts
    it('生成初稿真实调用成功时记录模型请求/响应日志', async () => {
      const realModel = {
        id: 'm-draft-log',
        protocol: 'openai_compatible',
        modelId: 'gpt-4o',
        baseUrl: 'https://api.openai.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-draft-log-abcdefgh'),
        purposes: ['generate_draft'],
      }
      const responseBody = JSON.stringify({
        choices: [{ message: { content: '生成的正文内容' } }],
      })
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => responseBody,
      } as never)

      await service.generateArticle(ctx)

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorType: OperationActorType.Ai,
          module: 'ai',
          action: 'generate_draft',
          result: OperationResult.Success,
          detail: expect.objectContaining({
            request: expect.objectContaining({
              payloadText: expect.stringContaining('生成文章正文初稿'),
              headers: expect.objectContaining({ Authorization: '[REDACTED]' }),
            }),
            response: expect.objectContaining({ bodyText: responseBody }),
          }),
        }),
      )
    })

    it('生成初稿全部模型失败降级 mock 时记录 partial_success 日志', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm1',
          protocol: 'openai_compatible',
          modelId: 'm1',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-m1-abcdefghijklmnop'),
          purposes: ['generate_draft'],
        },
        {
          id: 'm2',
          protocol: 'openai_compatible',
          modelId: 'm2',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-m2-abcdefghijklmnop'),
          purposes: ['generate_draft'],
        },
      ])
      fetchSpy.mockRejectedValue(new Error('upstream down'))

      const result = await service.generateArticle(ctx)

      expect(result.degraded).toBe(true)
      // 每条真实调用失败一条 failed 日志
      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'generate_draft',
          result: OperationResult.Failed,
          errorMessage: 'upstream down',
        }),
      )
      // 降级一条 partial_success，attemptedModelId 为最后尝试模型
      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'generate_draft',
          result: OperationResult.PartialSuccess,
          detail: expect.objectContaining({ degraded: true, attemptedModelId: 'm2' }),
        }),
      )
    })
```

- [ ] **Step 2: 运行确认失败（红）**

```bash
cd apps/api && npx jest ai.service -t "生成初稿"
```

Expected: 新增 2 个用例 FAIL（`operationLogs.record` 未被调用）；既有 `生成初稿` 相关用例 PASS。

- [ ] **Step 3: 最小实现（绿）**

修改 `apps/api/src/modules/ai/ai.service.ts`：

(a) `callModel` 中调用 `callModelText` 补传 logContext（L698）：

```ts
    const body = this.stripLeadingMarkdownTitle(
      await this.callModelText(model, this.buildPrompt(ctx), 2000, {
        action: 'generate_draft',
      }),
    )
```

(b) `generateArticle` 末尾降级分支（`return { ...this.mockGenerate(ctx, attemptedId), degraded: true }` 之前）插入：

```ts
    await this.recordDegradedLog({
      action: 'generate_draft',
      attemptedModelId: attemptedId,
      reason: '无可用真实模型或全部候选模型调用失败',
    })
```

(c) 在 `mockGenerate` 方法之前新增私有方法：

```ts
  /** 降级 mock 时记录 partial_success 操作日志（无请求/响应体），便于排查降级原因 */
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

- [ ] **Step 4: 运行确认通过（绿）**

```bash
cd apps/api && npx jest ai.service
```

Expected: 全部用例 PASS（含新增 2 个与既有 generateArticle 用例；既有用例只断言 body/degraded，不受日志影响）。

- [ ] **Step 5: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/api/src/modules/ai/ai.service.spec.ts apps/api/src/modules/ai/ai.service.ts && git commit -m "feat(ai): 生成初稿记录模型请求/响应日志，降级 mock 记 partial_success

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 4: 文章改写接入模型调用日志

**Files:**
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Modify: `apps/api/src/modules/ai/ai.service.ts`

- [ ] **Step 1: 写失败测试**

在 `apps/api/src/modules/ai/ai.service.spec.ts` 的 `describe('rewriteArticle', ...)` 块内 `uses only active rewrite/general models in auto mode` 用例之后追加：

```ts
    it('改写成功时记录模型请求/响应日志', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm-rewrite',
          protocol: 'openai_compatible',
          modelId: 'rewrite-model',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-rewrite-log-abcdefgh'),
          purposes: ['rewrite'],
          createdAt: new Date('2026-01-01'),
        },
      ])
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify({ choices: [{ message: { content: '# 新标题\n\n正文' } }] }),
      } as never)

      await service.rewriteArticle({
        modelId: null,
        style: null,
        materials: [{ title: '素材 A', summary: '摘要', excerpt: '正文摘录', sourceUrl: null }],
        instruction: '精简表达',
        markdown: '# 原文\n\n旧正文',
      })

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorType: OperationActorType.Ai,
          module: 'ai',
          action: 'rewrite',
          result: OperationResult.Success,
          detail: expect.objectContaining({
            request: expect.objectContaining({
              payloadText: expect.stringContaining('精简表达'),
            }),
            response: expect.objectContaining({
              bodyText: expect.stringContaining('# 新标题'),
            }),
          }),
        }),
      )
    })
```

- [ ] **Step 2: 运行确认失败（红）**

```bash
cd apps/api && npx jest ai.service -t "改写"
```

Expected: 新增用例 FAIL（`operationLogs.record` 未收到 rewrite 记录）；既有改写用例 PASS。

- [ ] **Step 3: 最小实现（绿）**

修改 `apps/api/src/modules/ai/ai.service.ts` 的 `rewriteArticle`（L219）：

```ts
        const markdown = (
          await this.callModelText(candidate, prompt, 4000, {
            action: 'rewrite',
          })
        )
          .trim()
          .replace(/^```(?:markdown|md)?\s*/i, '')
          .replace(/\s*```$/, '')
          .trim()
```

- [ ] **Step 4: 运行确认通过（绿）**

```bash
cd apps/api && npx jest ai.service
```

Expected: 全部用例 PASS。

- [ ] **Step 5: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/api/src/modules/ai/ai.service.spec.ts apps/api/src/modules/ai/ai.service.ts && git commit -m "feat(ai): 文章改写记录模型请求/响应日志

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 5: 素材摘要接入模型调用日志 + 降级日志

**Files:**
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Modify: `apps/api/src/modules/ai/ai.service.ts`

- [ ] **Step 1: 写失败测试（成功路径 + 无模型降级路径）**

在 `apps/api/src/modules/ai/ai.service.spec.ts` 的 `describe('summarizeMaterial 素材摘要', ...)` 块末尾追加两个用例：

```ts
    it('素材摘要真实调用成功时记录 material 目标日志', async () => {
      prisma.material.findUnique.mockResolvedValue({
        id: 'mat-1',
        title: '素材标题',
        body: '素材正文内容',
        description: null,
      })
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm-sum',
          protocol: 'openai_compatible',
          modelId: 'summary-model',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-summary-log-abcdefgh'),
          purposes: ['summarize'],
        },
      ])
      prisma.generationTrace.create.mockResolvedValue({ id: 'trace-sum' })
      prisma.material.update.mockResolvedValue({})
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify({ choices: [{ message: { content: '简洁摘要内容' } }] }),
      } as never)

      await service.summarizeMaterial('mat-1')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'summarize',
          result: OperationResult.Success,
          targetType: 'material',
          targetId: 'mat-1',
          targetTitle: '素材标题',
        }),
      )
    })

    it('素材摘要无可用模型时记录 partial_success 降级日志', async () => {
      prisma.material.findUnique.mockResolvedValue({
        id: 'mat-1',
        title: '素材标题',
        body: '素材正文内容',
        description: null,
      })
      prisma.modelConfig.findMany.mockResolvedValue([])
      prisma.generationTrace.create.mockResolvedValue({ id: 'trace-sum' })
      prisma.material.update.mockResolvedValue({})

      await service.summarizeMaterial('mat-1')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'summarize',
          result: OperationResult.PartialSuccess,
          targetType: 'material',
          targetId: 'mat-1',
          detail: expect.objectContaining({ degraded: true }),
        }),
      )
      expect(fetchSpy).not.toHaveBeenCalled()
    })
```

- [ ] **Step 2: 运行确认失败（红）**

```bash
cd apps/api && npx jest ai.service -t "素材摘要"
```

Expected: 新增 2 个用例 FAIL；既有摘要用例 PASS。

- [ ] **Step 3: 最小实现（绿）**

修改 `apps/api/src/modules/ai/ai.service.ts` 的 `summarizeMaterial`：

(a) 真实调用补传 logContext（L250-254）：

```ts
        summary = await this.callModelText(
          model,
          `请为以下内容生成不超过 120 字的简洁摘要，突出核心信息：\n${text.slice(0, 4000)}`,
          300,
          {
            action: 'summarize',
            targetType: 'material',
            targetId: materialId,
            targetTitle: material.title,
          },
        )
```

(b) `catch` 分支（真实调用失败）在 `summary = this.mockSummary(text)` 之后插入：

```ts
        await this.recordDegradedLog({
          action: 'summarize',
          targetType: 'material',
          targetId: materialId,
          targetTitle: material.title,
          attemptedModelId: model?.id,
          reason: '真实模型调用失败',
        })
```

(c) `else` 分支（无可用模型/测试 key）在 `summary = this.mockSummary(text)` 之后插入：

```ts
      await this.recordDegradedLog({
        action: 'summarize',
        targetType: 'material',
        targetId: materialId,
        targetTitle: material.title,
        attemptedModelId: model?.id,
        reason: '未配置可用模型',
      })
```

- [ ] **Step 4: 运行确认通过（绿）**

```bash
cd apps/api && npx jest ai.service
```

Expected: 全部用例 PASS。

- [ ] **Step 5: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/api/src/modules/ai/ai.service.spec.ts apps/api/src/modules/ai/ai.service.ts && git commit -m "feat(ai): 素材摘要记录模型请求/响应日志，降级 mock 记 partial_success

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 6: 热点补全接入模型调用日志 + 降级日志

**Files:**
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Modify: `apps/api/src/modules/ai/ai.service.ts`

- [ ] **Step 1: 写失败测试（成功路径 + 无模型降级路径）**

在 `apps/api/src/modules/ai/ai.service.spec.ts` 中 `enrichHotspot` 相关 describe 块末尾追加两个用例（若无独立 describe 块，则追加到 `summarizeMaterial` describe 块之后）：

```ts
  describe('enrichHotspot 热点补全日志', () => {
    it('热点补全真实调用成功时记录 hotspot 目标日志', async () => {
      prisma.hotspot.findUnique.mockResolvedValue({
        id: 'h1',
        title: '热点标题',
        summary: null,
        keywords: [],
        content: '热点正文内容',
      })
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm-enrich',
          protocol: 'openai_compatible',
          modelId: 'enrich-model',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-enrich-log-abcdefgh'),
          purposes: ['summarize'],
        },
      ])
      prisma.hotspot.update.mockResolvedValue({})
      prisma.generationTrace.create.mockResolvedValue({ id: 'trace-h' })
      fetchSpy.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify({
            choices: [{ message: { content: '摘要：一句话摘要\n关键词：A、B' } }],
          }),
      } as never)

      await service.enrichHotspot('h1')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'enrich_hotspot',
          result: OperationResult.Success,
          targetType: 'hotspot',
          targetId: 'h1',
          targetTitle: '热点标题',
        }),
      )
    })

    it('热点补全无可用模型时记录 partial_success 降级日志', async () => {
      prisma.hotspot.findUnique.mockResolvedValue({
        id: 'h1',
        title: '热点标题',
        summary: null,
        keywords: [],
        content: '热点正文内容',
      })
      prisma.modelConfig.findMany.mockResolvedValue([])
      prisma.hotspot.update.mockResolvedValue({})
      prisma.generationTrace.create.mockResolvedValue({ id: 'trace-h' })

      await service.enrichHotspot('h1')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'enrich_hotspot',
          result: OperationResult.PartialSuccess,
          targetType: 'hotspot',
          targetId: 'h1',
          detail: expect.objectContaining({ degraded: true }),
        }),
      )
      expect(fetchSpy).not.toHaveBeenCalled()
    })
  })
```

- [ ] **Step 2: 运行确认失败（红）**

```bash
cd apps/api && npx jest ai.service -t "热点补全日志"
```

Expected: 新增 2 个用例 FAIL；既有热点补全用例 PASS。

- [ ] **Step 3: 最小实现（绿）**

修改 `apps/api/src/modules/ai/ai.service.ts` 的 `enrichHotspot`：

(a) 真实调用补传 logContext（L460）：

```ts
        const parsed = this.parseEnrich(
          await this.callModelText(model, prompt, 400, {
            action: 'enrich_hotspot',
            targetType: 'hotspot',
            targetId: hotspotId,
            targetTitle: hotspot.title,
          }),
          fallback,
        )
```

(b) `catch` 分支在 `keywords = fallback.keywords` 之后插入：

```ts
        await this.recordDegradedLog({
          action: 'enrich_hotspot',
          targetType: 'hotspot',
          targetId: hotspotId,
          targetTitle: hotspot.title,
          attemptedModelId: model?.id,
          reason: '真实模型调用失败',
        })
```

(c) `else` 分支在 `keywords = fallback.keywords` 之后插入：

```ts
      await this.recordDegradedLog({
        action: 'enrich_hotspot',
        targetType: 'hotspot',
        targetId: hotspotId,
        targetTitle: hotspot.title,
        attemptedModelId: model?.id,
        reason: '未配置可用模型',
      })
```

- [ ] **Step 4: 运行确认通过（绿）**

```bash
cd apps/api && npx jest ai.service
```

Expected: 全部用例 PASS。

- [ ] **Step 5: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/api/src/modules/ai/ai.service.spec.ts apps/api/src/modules/ai/ai.service.ts && git commit -m "feat(ai): 热点补全记录模型请求/响应日志，降级 mock 记 partial_success

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 7: 全量回归 + 类型检查

**Files:**
- 无新增/修改

- [ ] **Step 1: 后端全量测试**

```bash
cd apps/api && npx jest
```

Expected: 全部 PASS（含既有 99 个单测 + 新增用例）。

- [ ] **Step 2: 类型检查**

```bash
cd apps/api && npx nest build
```

Expected: 构建成功，无类型错误。

- [ ] **Step 3: 确认工作区状态**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git status && git log --oneline -6
```

Expected: 本功能 6 个提交（fix(operation-logs) / feat(operation-logs) / feat(ai)×4）在列；工作区除既有无关改动（ai.service.ts 的 RECOMMENDATION_HOTSPOT_INPUT_LIMIT 未提交修改、logo.png、crawlers/）外无本计划遗留文件。

- [ ] **Step 4: 收尾确认**

本计划无需数据库变更、无前端改动、无 shared 包改动，故不需要 prisma migrate / shared build / vue-tsc。

---

## 自检清单（Self-Review）

- 规格覆盖：初稿（Task 3）/ 改写（Task 4）/ 摘要（Task 5）/ 热点补全（Task 6）真实调用日志 ✅；降级 mock partial_success 日志（Task 3/5/6）✅；sanitizer 截断（Task 1）✅；动作目录 summarize（Task 2）✅；推荐角度已接入不动 ✅；不改前端/GenerationTrace/workbench 业务日志 ✅。
- 占位符：所有步骤含完整代码与命令，无 TBD/TODO。
- 类型一致性：`recordDegradedLog` 签名在 Task 3 定义，Task 5/6 调用参数（action/targetType/targetId/targetTitle/attemptedModelId/reason）一致；`ModelCallLogContext` 字段（action/targetType/targetId/targetTitle）与 4 处调用一致。
