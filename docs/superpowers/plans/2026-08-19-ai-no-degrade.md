# 禁止 AI 调用降级 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 生成初稿 / 改写 / 素材摘要 / 热点补全 / 创作角度推荐全部 AI 操作禁止 mock 降级：失败或无可用模型时抛 `AiServiceException`（code=50010 + 具体原因），前端清理 degraded 相关逻辑。

**Architecture:** 新增 `AiServiceException`（errorCode 默认 50010）并由全局 `AllExceptionsFilter` 识别透出；`AIService` 删除 mockGenerate/mockSummary/mockKeywords/recordDegradedLog 及 `degraded` 字段，各方法失败/无模型统一抛 AiServiceException；workbench 返回去掉 degraded；前端 AiDraftModal、首页推荐清理 degraded 分支。设计文档：`docs/superpowers/specs/2026-08-19-ai-no-degrade-design.md`。

**Tech Stack:** NestJS + Prisma；Vue 3 + Naive UI；Jest（TDD 先红后绿）。

**⚠️ 工作区前置注意：** `apps/api/src/modules/ai/ai.service.ts` 存在未提交改动（RECOMMENDATION_HOTSPOT_INPUT_LIMIT 50→10），与本次无关，提交时用 `git add -p` 仅暂存相关 hunk，保持该改动未暂存。

---

## File Structure

- Create: `apps/api/src/common/errors/ai-service.exception.ts` — AiServiceException
- Modify: `apps/api/src/common/filters/all-exceptions.filter.ts` — 识别 AiServiceException → code 50010
- Modify: `apps/api/src/common/filters/all-exceptions.filter.spec.ts` — 新增 50010 透出用例
- Modify: `apps/api/src/modules/ai/ai.service.ts` — 5 个方法改抛 AiServiceException，删除 mock 方法与 degraded 字段
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts` — 降级用例改抛错断言
- Modify: `apps/api/src/modules/workbench/workbench.service.ts` — generateDraft 返回去掉 degraded
- Modify: `apps/api/src/modules/workbench/workbench.service.spec.ts` — 适配返回字段
- Modify: `apps/web/src/components/common/AiDraftModal.vue` — 删除降级提示分支
- Modify: `apps/web/src/components/common/AiDraftModal.spec.ts` — 适配
- Modify: `apps/web/src/utils/opportunity.ts` — 清理 degraded 分支
- Modify: `apps/web/src/utils/opportunity.spec.ts` — 适配

---

## Task 1: 新增 AiServiceException + 过滤器识别（TDD）

**Files:**
- Create: `apps/api/src/common/errors/ai-service.exception.ts`
- Modify: `apps/api/src/common/filters/all-exceptions.filter.spec.ts`
- Modify: `apps/api/src/common/filters/all-exceptions.filter.ts`

- [ ] **Step 1: 写失败测试**

在 `apps/api/src/common/filters/all-exceptions.filter.spec.ts` 末尾（`describe` 内最后用例之后）追加：

```ts
  it('AiServiceException → code=50010，message 透出具体原因', () => {
    const exception = new AiServiceException('生成初稿失败：模型调用失败: 529')
    const { res, host } = mockHost({})
    filter.catch(exception, host)
    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 50010,
        message: '生成初稿失败：模型调用失败: 529',
      }),
    )
  })
```

文件顶部 import 增加：

```ts
import { AiServiceException } from '../errors/ai-service.exception'
```

- [ ] **Step 2: 运行确认失败（红）**

```bash
cd apps/api && npx jest all-exceptions.filter -t "AiServiceException"
```

Expected: FAIL —— `Cannot find module '../errors/ai-service.exception'`。

- [ ] **Step 3: 最小实现（绿）**

Create `apps/api/src/common/errors/ai-service.exception.ts`：

```ts
/**
 * AI 调用失败异常：业务错误码固定 50010（AI_CALL_FAILED），
 * message 携带具体原因（模型调用失败 / 未配置可用模型等），便于前端与日志直接展示。
 */
export class AiServiceException extends Error {
  constructor(
    message: string,
    public readonly errorCode: string = '50010',
  ) {
    super(message)
  }
}
```

`all-exceptions.filter.ts`：import 增加 `AiServiceException`；在 `catch` 方法中 `if (exception instanceof HttpException)` 分支**之前**插入：

```ts
    if (exception instanceof AiServiceException) {
      response
        .status(500)
        .json(fail(exception.errorCode, exception.message))
      return
    }
```

- [ ] **Step 4: 运行确认通过（绿）**

```bash
cd apps/api && npx jest all-exceptions.filter
```

Expected: 全部用例 PASS。

- [ ] **Step 5: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/api/src/common/errors/ai-service.exception.ts apps/api/src/common/filters/all-exceptions.filter.ts apps/api/src/common/filters/all-exceptions.filter.spec.ts && git commit -m "feat(common): AiServiceException 50010 由全局过滤器透出

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 2: ai.service 生成初稿/改写改抛 AiServiceException（TDD）

**Files:**
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Modify: `apps/api/src/modules/ai/ai.service.ts`

- [ ] **Step 1: 写失败测试**

`apps/api/src/modules/ai/ai.service.spec.ts`：
- import 增加 `AiServiceException`（从 `../../common/errors/ai-service.exception`）。
- 将 `generateArticle 失败回退链与 degraded 信号` describe 中以下用例**替换**：

原 `全部启用模型失败时降级 mock 并标记 degraded=true，记录最后尝试的模型` 替换为：

```ts
    it('全部启用模型失败时抛 50010 且 message 含具体原因', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        realModel('m1', ['generate_draft']),
        realModel('m2', ['generate_draft']),
      ])
      fetchSpy.mockRejectedValue(new Error('upstream down'))

      await expect(service.generateArticle(ctx)).rejects.toThrow(
        '生成初稿失败：upstream down',
      )
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    })
```

原 `无可用模型时直接走 mock` 替换为：

```ts
    it('无可用模型时抛 50010 提示未配置模型', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([])
      await expect(service.generateArticle(ctx)).rejects.toThrow(
        '未配置可用的生成初稿模型',
      )
      expect(fetchSpy).not.toHaveBeenCalled()
    })
```

原 `测试 key（含 test）不会发起真实模型调用，直接走 mock` 替换为：

```ts
    it('只有测试 key 时视为无真实模型，抛 50010', async () => {
      const testModel = {
        id: 'm-test',
        protocol: 'openai_compatible',
        name: '测试模型',
        modelId: 'gpt-test',
        baseUrl: 'https://api.test.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-test-placeholder-key'),
      }
      prisma.modelConfig.findMany.mockResolvedValue([testModel])

      await expect(service.generateArticle(ctx)).rejects.toThrow(
        '未配置可用的生成初稿模型',
      )
      expect(fetchSpy).not.toHaveBeenCalled()
    })
```

`真实模型成功返回时 degraded=false` 中删除 `expect(result.degraded).toBe(false)` 断言。

`生成初稿全部模型失败降级 mock 时记录 partial_success 日志` 替换为：

```ts
    it('生成初稿全部模型失败时抛 50010，failed 操作日志仍记录', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm1',
          protocol: 'openai_compatible',
          modelId: 'm1',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-m1-abcdefghijklmnop'),
          purposes: ['generate_draft'],
        },
      ])
      fetchSpy.mockRejectedValue(new Error('upstream down'))

      await expect(service.generateArticle(ctx)).rejects.toThrow('upstream down')

      expect(operationLogs.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'generate_draft',
          result: OperationResult.Failed,
          errorMessage: 'upstream down',
        }),
      )
    })
```

`改写` describe 中 `throws when every automatic candidate fails instead of returning fake prose` 用例的断言改为：

```ts
      await expect(service.rewriteArticle(input)).rejects.toThrow(
        '文章改写失败：offline',
      )
```

- [ ] **Step 2: 运行确认失败（红）**

```bash
cd apps/api && npx jest ai.service -t "生成初稿|改写"
```

Expected: 新增/替换用例 FAIL（当前仍返回 mock 或抛 BadRequestException，message 不匹配）。

- [ ] **Step 3: 最小实现（绿）**

`apps/api/src/modules/ai/ai.service.ts`：

(a) import 增加：

```ts
import { AiServiceException } from '../../common/errors/ai-service.exception'
```

(b) `generateArticle` 整体替换为（删除降级与 recordDegradedLog 调用）：

```ts
  /**
   * 生成初稿：按用途回退遍历启用模型，逐个尝试真实调用；
   * 无可用真实模型或全部调用失败时抛 50010（禁止 mock 降级）。
   */
  async generateArticle(ctx: GenerateArticleContext): Promise<GenerateArticleResult> {
    const candidates = ctx.modelId
      ? await this.prisma.modelConfig
          .findUnique({ where: { id: ctx.modelId } })
          .then((m) => (m ? [m] : []))
      : await this.pickModels(ModelPurpose.GenerateDraft)

    let lastError: unknown = null
    for (const model of candidates) {
      if (!this.isRealKey(model.apiKeyEncrypted)) continue
      try {
        const result = await this.callModel(model, ctx)
        return result
      } catch (error) {
        lastError = error
        // 回退尝试下一个启用模型；全部失败后抛 50010
      }
    }
    if (!lastError) {
      throw new AiServiceException('未配置可用的生成初稿模型')
    }
    throw new AiServiceException(
      `生成初稿失败：${lastError instanceof Error ? lastError.message : '未知错误'}`,
    )
  }
```

(c) `GenerateArticleResult` 接口删除 `degraded` 字段（含注释行）；`callModel` 返回值删除 `degraded: false`。

(d) `rewriteArticle` 末尾抛错改为：

```ts
    throw new AiServiceException(
      `文章改写失败：${lastError instanceof Error ? lastError.message : '未知错误'}`,
    )
```

（删除原 `BadRequestException('AI 改写失败：...')`；若 `BadRequestException` 不再被使用，检查并删除 import——注意 `rewriteArticle` 开头 `没有可用的文章改写模型` 与 `所选模型不可用于文章改写` 仍用 BadRequestException，保留 import。）

- [ ] **Step 4: 运行确认通过（绿）**

```bash
cd apps/api && npx jest ai.service
```

Expected: 全部用例 PASS（不含 RECOMMENDATION 相关既有失败）。

- [ ] **Step 5: 提交（hunk 级暂存）**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && printf 'n\ny\ny\ny\ny\ny\ny\n' | git add -p apps/api/src/modules/ai/ai.service.ts && git add apps/api/src/modules/ai/ai.service.spec.ts && git commit -m "feat(ai): 生成初稿/改写禁止降级，失败抛 50010

Co-Authored-By: Claude <noreply@anthropic.com>"
```

（`git add -p` 时第 1 个 hunk（RECOMMENDATION_HOTSPOT_INPUT_LIMIT）选 n，其余选 y；hunk 数以实际为准逐 hunk 确认。）

---

## Task 3: ai.service 摘要/热点补全/推荐改抛 AiServiceException（TDD）

**Files:**
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Modify: `apps/api/src/modules/ai/ai.service.ts`

- [ ] **Step 1: 写失败测试**

`apps/api/src/modules/ai/ai.service.spec.ts`：

`summarizeMaterial 素材摘要` describe 中 `测试 key 走 mock 摘要，写回 aiSummary 并记录 trace` 替换为：

```ts
    it('测试 key 视为无真实模型，抛 50010', async () => {
      prisma.material.findUnique.mockResolvedValue({
        id: 'mat-1',
        title: '测试素材',
        body: '素材正文',
        description: null,
      })
      prisma.modelConfig.findMany.mockResolvedValue([{
        id: 'm-sum',
        protocol: 'openai_compatible',
        modelId: 'gpt-sum',
        baseUrl: 'https://x.com',
        apiKeyEncrypted: crypto.encrypt('sk-test-summary-key'),
        purposes: ['summarize'],
      }])

      await expect(service.summarizeMaterial('mat-1')).rejects.toThrow(
        '未配置可用的素材摘要模型',
      )
      expect(fetchSpy).not.toHaveBeenCalled()
    })
```

`素材摘要无可用模型时记录 partial_success 降级日志` 替换为：

```ts
    it('素材摘要无可用模型时抛 50010', async () => {
      prisma.material.findUnique.mockResolvedValue({
        id: 'mat-1',
        title: '素材标题',
        body: '素材正文内容',
        description: null,
      })
      prisma.modelConfig.findMany.mockResolvedValue([])

      await expect(service.summarizeMaterial('mat-1')).rejects.toThrow(
        '未配置可用的素材摘要模型',
      )
      expect(fetchSpy).not.toHaveBeenCalled()
    })
```

新增（真实调用失败）：

```ts
    it('素材摘要真实调用失败时抛 50010 且 message 含原因', async () => {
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
      fetchSpy.mockRejectedValue(new Error('model timeout'))

      await expect(service.summarizeMaterial('mat-1')).rejects.toThrow(
        '素材摘要失败：model timeout',
      )
    })
```

`enrichHotspot` describe 中 `热点补全无可用模型时记录 partial_success 降级日志` 替换为：

```ts
    it('热点补全无可用模型时抛 50010', async () => {
      prisma.hotspot.findUnique.mockResolvedValue({
        id: 'h1',
        title: '热点标题',
        summary: null,
        keywords: [],
        content: '热点正文内容',
      })
      prisma.modelConfig.findMany.mockResolvedValue([])

      await expect(service.enrichHotspot('h1')).rejects.toThrow(
        '未配置可用的热点补全模型',
      )
      expect(fetchSpy).not.toHaveBeenCalled()
    })
```

`recommendOpportunities 角度推荐` describe 中 `无 recommend_opportunities 用途模型时直接抛错，不降级 mock` 与 `仅有通用模型时也直接抛错，不跨用途降级` 用例断言 message 改为 `未配置可用的内容推荐模型`（已一致则不动）；`推荐模型失败时不降级到通用模型，直接抛错` 用例断言 `rejects.toThrow('模型调用失败: 529')` 保持。

- [ ] **Step 2: 运行确认失败（红）**

```bash
cd apps/api && npx jest ai.service -t "素材摘要|热点补全"
```

Expected: 替换/新增用例 FAIL（当前降级返回或 message 不匹配）。

- [ ] **Step 3: 最小实现（绿）**

`apps/api/src/modules/ai/ai.service.ts`：

(a) `summarizeMaterial` 替换为：

```ts
  async summarizeMaterial(materialId: string) {
    const material = await this.prisma.material.findUnique({
      where: { id: materialId },
    })
    if (!material) throw new NotFoundException('素材不存在')
    const text = material.body ?? material.description ?? material.title ?? ''

    const model = await this.pickModel(ModelPurpose.Summarize)
    if (!model || !this.isRealKey(model.apiKeyEncrypted)) {
      throw new AiServiceException('未配置可用的素材摘要模型')
    }

    let summary: string
    try {
      summary = await this.callModelText(
        model,
        `请为以下内容生成不超过 120 字的简洁摘要，突出核心信息：\n${text.slice(0, 4000)}`,
        undefined,
        {
          action: 'summarize',
          targetType: 'material',
          targetId: materialId,
          targetTitle: material.title,
        },
      )
    } catch (error) {
      throw new AiServiceException(
        `素材摘要失败：${error instanceof Error ? error.message : '未知错误'}`,
      )
    }

    const trace = await this.prisma.generationTrace.create({
      data: {
        targetType: GenerationTargetType.Material,
        targetId: materialId,
        action: GenerationAction.Summarize,
        modelConfigId: model.id,
        requestSnapshot: { textLength: text.length },
        responseSnapshot: { summaryLength: summary.length },
        status: GenerationStatus.Success,
      },
    })
    await this.prisma.material.update({
      where: { id: materialId },
      data: { aiSummary: summary },
    })
    return { summary, modelConfigId: model.id, traceId: trace.id }
  }
```

(b) `enrichHotspot` 替换为：

```ts
  async enrichHotspot(hotspotId: string): Promise<{ summary: string; keywords: string[] }> {
    const hotspot = await this.prisma.hotspot.findUnique({ where: { id: hotspotId } })
    if (!hotspot) throw new NotFoundException('热点不存在')

    const existingKeywords: string[] = Array.isArray(hotspot.keywords)
      ? hotspot.keywords.filter((k): k is string => typeof k === 'string')
      : hotspot.keywords
        ? [String(hotspot.keywords)]
        : []
    // 摘要缺失或关键词不足才需要富化
    if (hotspot.summary && existingKeywords.length >= 2) {
      return { summary: hotspot.summary, keywords: existingKeywords }
    }

    const text = (hotspot.content ?? hotspot.title ?? '').trim().slice(0, 4000)
    const model = await this.pickModel(ModelPurpose.Summarize)
    if (!model || !this.isRealKey(model.apiKeyEncrypted)) {
      throw new AiServiceException('未配置可用的热点补全模型')
    }

    let summary = hotspot.summary ?? ''
    let keywords: string[] = existingKeywords
    try {
      const prompt = [
        '请根据以下热点信息生成创作素材：',
        text,
        '',
        '输出要求，每行一个：',
        '摘要：不超过 80 字的一句话摘要',
        '关键词：3-5 个中文关键词，用逗号分隔',
      ].join('\n')
      const fallback = { summary: hotspot.summary ?? '', keywords: existingKeywords }
      const parsed = this.parseEnrich(
        await this.callModelText(model, prompt, undefined, {
          action: 'enrich_hotspot',
          targetType: 'hotspot',
          targetId: hotspotId,
          targetTitle: hotspot.title,
        }),
        fallback,
      )
      summary = parsed.summary
      keywords = parsed.keywords
    } catch (error) {
      throw new AiServiceException(
        `热点补全失败：${error instanceof Error ? error.message : '未知错误'}`,
      )
    }

    const merged = Array.from(new Set([...existingKeywords, ...keywords])).slice(0, 6)
    await this.prisma.hotspot.update({
      where: { id: hotspotId },
      data: { ...(hotspot.summary ? {} : { summary }), keywords: merged },
    })

    await this.prisma.generationTrace.create({
      data: {
        targetType: GenerationTargetType.Hotspot,
        targetId: hotspotId,
        action: GenerationAction.Summarize,
        modelConfigId: model.id,
        requestSnapshot: { textLength: text.length },
        responseSnapshot: { summaryLength: summary.length, keywordCount: merged.length },
        status: GenerationStatus.Success,
      },
    })
    return { summary: hotspot.summary ?? summary, keywords: merged }
  }
```

（`fallback` 仍用于 parseEnrich 缺行兜底——这是解析缺省而非降级，保留；`mockSummary`/`mockKeywords` 调用被移除。）

(c) `recommendOpportunities` 的 `if (!model) throw new BadRequestException(...)` 改为：

```ts
    if (!model) throw new AiServiceException('未配置可用的内容推荐模型')
```

`recommendStructuredOpportunities` 的 `if (!models.length)` 抛错与末尾抛错改为：

```ts
    if (!models.length) {
      throw new AiServiceException('未配置可用的内容推荐模型')
    }
```

```ts
    // 所有推荐用途模型均调用失败 → 抛 50010，不降级 mock、不跨用途回退
    throw lastError instanceof Error
      ? new AiServiceException(`内容推荐失败：${lastError.message}`)
      : new AiServiceException('内容推荐失败：未知错误')
```

(d) 删除私有方法 `mockGenerate`、`mockSummary`、`mockKeywords`、`recordDegradedLog` 及其全部调用点（调用点已在上述替换中移除）。删除 `StructuredOpportunityResult.degraded` 字段与 `recommendStructuredOpportunities` 成功分支的 `degraded: false`、`recommendOpportunitiesForDashboard` 内相关返回。若 `BadRequestException` 已无其他用途则从 import 移除（检查 `rewriteArticle` 仍用，保留）。

- [ ] **Step 4: 运行确认通过（绿）**

```bash
cd apps/api && npx jest ai.service
```

Expected: 全部用例 PASS（不含 RECOMMENDATION 既有失败）。若 import 报 unused，按 (d) 调整。

- [ ] **Step 5: 提交（hunk 级暂存）**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && printf 'n\ny\ny\ny\ny\ny\ny\ny\ny\ny\ny\ny\n' | git add -p apps/api/src/modules/ai/ai.service.ts && git add apps/api/src/modules/ai/ai.service.spec.ts && git commit -m "feat(ai): 摘要/热点补全/推荐禁止降级，失败抛 50010

Co-Authored-By: Claude <noreply@anthropic.com>"
```

（第 1 个 hunk（RECOMMENDATION）选 n，其余选 y，逐 hunk 确认。）

---

## Task 4: workbench 去掉 degraded 返回

**Files:**
- Modify: `apps/api/src/modules/workbench/workbench.service.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.spec.ts`

- [ ] **Step 1: 写失败测试**

`workbench.service.spec.ts` 中 `generateDraft 生成初稿并创建 GenerationTrace 与版本，灵感转草稿` 用例中删除对返回对象 `degraded` 字段的断言（如 `expect(result.degraded).toBe(false)`）。

- [ ] **Step 2: 实现**

`workbench.service.ts` `generateDraft` 返回对象删除：

```ts
      // 无可用模型或全部候选模型调用失败时降级为规则 mock，前端据此提示「AI 暂不可用」
      degraded: generated.degraded,
```

- [ ] **Step 3: 验证**

```bash
cd apps/api && npx jest workbench.service && npx nest build
```

Expected: PASS + 构建通过。

- [ ] **Step 4: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/api/src/modules/workbench/workbench.service.ts apps/api/src/modules/workbench/workbench.service.spec.ts && git commit -m "feat(workbench): 生成初稿返回去掉 degraded 字段

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 5: 前端清理 degraded（AiDraftModal + 首页推荐）

**Files:**
- Modify: `apps/web/src/components/common/AiDraftModal.vue`
- Modify: `apps/web/src/components/common/AiDraftModal.spec.ts`
- Modify: `apps/web/src/utils/opportunity.ts`
- Modify: `apps/web/src/utils/opportunity.spec.ts`

- [ ] **Step 1: 修改 AiDraftModal**

`AiDraftModal.vue` 提交成功提示改为（删除 degraded 分支）：

```ts
    const response = await workbenchApi.createAiDraft(payload as never)
    message.success('AI 初稿已生成')
    emit('created', { articleId: response.data.articleId })
    emit('update:show', false)
```

- [ ] **Step 2: 修改 AiDraftModal.spec**

`AiDraftModal.spec.ts` 中 mock 返回 `degraded: false` 字段删除；新增/改造断言成功提示为「AI 初稿已生成」（删除降级分支断言，如 `degraded: true` 提示「已生成初稿（当前为降级内容）」相关用例）。

- [ ] **Step 3: 修改 opportunity.ts**

`apps/web/src/utils/opportunity.ts`：`opportunityStatusHint` 中删除 degraded 相关分支与文案，保留 warnings 分支：

```ts
export function opportunityStatusHint(
  opportunity: Pick<Opportunity, 'warnings'>,
) {
  if (!opportunity.warnings.length) return null

  const technicalDetails = opportunity.warnings
    .map((warning) => {
      const match = warning.match(/(?:模型调用失败|timeout|529|429|5\d\d).*/i)
      return match ? match[0] : null
    })
    .filter((item): item is string => Boolean(item))

  const detail = [
    '推荐生成时有提示信息。',
    technicalDetails.length ? `技术信息：${technicalDetails.join('；')}` : '',
  ]
    .filter(Boolean)
    .join('')

  return {
    label: '需留意',
    detail,
  }
}
```

（`Opportunity` 类型若仍引用 `degraded` 字段——该字段来自后端推荐结果，保留类型字段但前端不再消费；如类型定义处可同步删除则一并处理，否则保留。）

- [ ] **Step 4: 修改 opportunity.spec**

`opportunity.spec.ts`：删除 `turns degraded technical warnings into a compact status hint` 用例（或改为仅 warnings 分支），保留 `does not show a status hint for verified AI opportunities`（入参去掉 `degraded: false`）。

- [ ] **Step 5: 验证**

```bash
npm run build --workspace @vibe-scribe/web
```

Expected: vue-tsc + 构建通过。

- [ ] **Step 6: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/web/src/components/common/AiDraftModal.vue apps/web/src/components/common/AiDraftModal.spec.ts apps/web/src/utils/opportunity.ts apps/web/src/utils/opportunity.spec.ts && git commit -m "feat(web): 清理 AI 降级 degraded 提示逻辑

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 6: 全量回归

**Files:**
- 无新增/修改

- [ ] **Step 1: 后端全量测试**

```bash
cd apps/api && npx jest
```

Expected: 全部 PASS。若 RECOMMENDATION_HOTSPOT_INPUT_LIMIT 相关 2 个用例（断言 take: 50/hotspot-50）失败，属工作区未提交改动导致，与本次无关，保持未暂存即可。

- [ ] **Step 2: 类型检查 + 前端构建**

```bash
cd apps/api && npx nest build
npm run build --workspace @vibe-scribe/web
```

Expected: 均成功。

- [ ] **Step 3: 工作区核对**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git status && git log --oneline -8
```

Expected: 本功能提交在列；工作区仅剩 RECOMMENDATION_HOTSPOT_INPUT_LIMIT 未提交改动与既有 untracked（logo.png、crawlers/）。

- [ ] **Step 4: 实测（可选）**

停用全部模型 → 工作台生成初稿，期望响应 `code=50010, message=未配置可用的生成初稿模型`；配置真实模型且代理 529 → `code=50010, message=生成初稿失败：模型调用失败: 529`。

---

## 自检清单（Self-Review）

- 规格覆盖：AiServiceException + 过滤器（Task 1）✅ 初稿/改写（Task 2）✅ 摘要/热点补全/推荐 + 删除 mock 方法（Task 3）✅ workbench 去 degraded（Task 4）✅ 前端清理（Task 5）✅ 全量回归（Task 6）✅。
- 占位符：所有步骤含完整代码与命令，无 TBD/TODO。
- 类型一致性：`AiServiceException` 在 Task 1 定义，Task 2/3 统一引用（import 路径 `../../common/errors/ai-service.exception`）；`GenerateArticleResult`/`StructuredOpportunityResult` 的 `degraded` 字段在 Task 2/3 删除，workbench（Task 4）与前端（Task 5）不再引用；`parseEnrich` 的 `fallback` 保留（解析缺省兜底，非降级）。
