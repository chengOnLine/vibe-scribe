# maxTokens 绑定模型配置 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ModelConfig 新增可空 `maxTokens` 字段，AI 全部调用点（初稿/改写/摘要/热点补全/推荐）改用「模型值 ?? 4000」，删除所有硬编码 maxTokens。

**Architecture:** schema 加字段 → shared 类型 → DTO 校验 → models service 透传 → ai.service 统一解析（`maxTokens ?? model.maxTokens ?? 4000`）并让 5 个调用点传 `undefined` → 前端表单加输入框。设计文档：`docs/superpowers/specs/2026-08-19-model-max-tokens-design.md`。

**Tech Stack:** Prisma + NestJS；Vue 3 + Naive UI；@vibe-scribe/shared；Jest（TDD 先红后绿）。

**⚠️ 工作区前置注意：** `apps/api/src/modules/ai/ai.service.ts` 存在未提交改动（RECOMMENDATION_HOTSPOT_INPUT_LIMIT 50→10、多处 maxTokens 调大 4000→384000/200000 等）。本计划 Task 4 会把硬编码 maxTokens 全部替换为 `undefined`（这正是本功能目标），提交时用 `git add -p` 仅暂存相关 hunk；**RECOMMENDATION_HOTSPOT_INPUT_LIMIT 改动与本次无关，必须保持未暂存**。

---

## File Structure

- Modify: `apps/api/prisma/schema.prisma` — ModelConfig 加 `maxTokens Int? @map("max_tokens")`
- Create: `apps/api/prisma/migrations/<timestamp>_add_model_max_tokens/migration.sql` — 由 migrate dev 生成
- Modify: `packages/shared/src/types/config.ts` — ModelConfig 加 `maxTokens?: number | null`
- Modify: `apps/api/src/modules/models/dto/create-model.dto.ts` — 加可选 maxTokens 校验
- Modify: `apps/api/src/modules/models/dto/update-model.dto.ts` — 加可选 maxTokens 校验
- Modify: `apps/api/src/modules/models/models.service.ts` — create 写入 maxTokens，操作日志 detail 带值
- Modify: `apps/api/src/modules/models/models.service.spec.ts` — 新增 3 个用例
- Modify: `apps/api/src/modules/ai/ai.service.ts` — callModelText 解析 + 5 个调用点传 undefined
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts` — 新增 3 个用例
- Modify: `apps/web/src/pages/ModelPage.vue` — 表单输入框 + 卡片展示

---

## Task 1: Prisma schema 加 maxTokens 字段并迁移

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/<timestamp>_add_model_max_tokens/migration.sql`

- [ ] **Step 1: schema 增加字段**

在 `apps/api/prisma/schema.prisma` 的 `ModelConfig` 中，`purposes Json?` 之后、`description String? @db.Text` 之前插入：

```prisma
  maxTokens        Int?                 @map("max_tokens")
```

- [ ] **Step 2: 生成迁移**

API dev server 运行中会锁 query engine DLL，如失败先停服（Ctrl+C 或 taskkill）再执行：

```bash
npm run prisma:migrate --workspace @vibe-scribe/api -- --name add_model_max_tokens
```

Expected: 生成迁移文件、Prisma Client 重新生成、迁移应用到本地库 `vibe_scribe`。

- [ ] **Step 3: 验证 schema 编译**

```bash
cd apps/api && npx nest build
```

Expected: 构建成功（ModelConfig 类型含 `maxTokens`）。

- [ ] **Step 4: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/api/prisma/schema.prisma apps/api/prisma/migrations/ && git commit -m "feat(models): ModelConfig 增加 maxTokens 可空字段

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 2: shared 类型加 maxTokens

**Files:**
- Modify: `packages/shared/src/types/config.ts`

- [ ] **Step 1: 修改类型**

在 `packages/shared/src/types/config.ts` 的 `ModelConfig` 中，`purposes?: ModelPurpose[]` 之后插入：

```ts
  /** 单次请求最大输出 token 数；未配置时后端回退 4000 */
  maxTokens?: number | null
```

- [ ] **Step 2: 重建 shared**

```bash
npm run build --workspace @vibe-scribe/shared
```

Expected: shared 构建成功。

- [ ] **Step 3: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add packages/shared/src/types/config.ts && git commit -m "feat(shared): ModelConfig 类型增加 maxTokens

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 3: DTO 增加 maxTokens 校验

**Files:**
- Modify: `apps/api/src/modules/models/dto/create-model.dto.ts`
- Modify: `apps/api/src/modules/models/dto/update-model.dto.ts`

- [ ] **Step 1: create DTO**

`create-model.dto.ts` imports 改为：

```ts
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator'
```

在 `description?: string` 之前插入：

```ts
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(131072)
  maxTokens?: number
```

- [ ] **Step 2: update DTO**

`update-model.dto.ts` imports 改为：

```ts
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator'
```

在 `description?: string` 之前插入：

```ts
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(131072)
  maxTokens?: number
```

- [ ] **Step 3: 类型检查**

```bash
cd apps/api && npx nest build
```

Expected: 构建成功。

- [ ] **Step 4: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/api/src/modules/models/dto/create-model.dto.ts apps/api/src/modules/models/dto/update-model.dto.ts && git commit -m "feat(models): create/update DTO 支持 maxTokens（1~131072）

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 4: models.service 透传 maxTokens（TDD）

**Files:**
- Modify: `apps/api/src/modules/models/models.service.spec.ts`
- Modify: `apps/api/src/modules/models/models.service.ts`

- [ ] **Step 1: 写失败测试**

在 `apps/api/src/modules/models/models.service.spec.ts` 的 `update 传新 apiKey 时重新加密` 用例之后追加 3 个用例：

```ts
  it('create 传 maxTokens 时写入该值', async () => {
    prisma.modelConfig.create.mockImplementation(({ data }) => ({
      ...modelRecord,
      ...data,
      apiKeyEncrypted: data.apiKeyEncrypted,
    }))
    await service.create({
      protocol: 'openai_compatible',
      name: 'GPT',
      modelId: 'gpt-4o-mini',
      baseUrl: 'https://x.com',
      apiKey: 'sk-plain-secret-123456789',
      maxTokens: 8192,
    })
    const createCall = prisma.modelConfig.create.mock.calls[0][0].data
    expect(createCall.maxTokens).toBe(8192)
  })

  it('create 不传 maxTokens 时为 null', async () => {
    prisma.modelConfig.create.mockImplementation(({ data }) => ({
      ...modelRecord,
      ...data,
      apiKeyEncrypted: data.apiKeyEncrypted,
    }))
    await service.create({
      protocol: 'openai_compatible',
      name: 'GPT',
      modelId: 'gpt-4o-mini',
      baseUrl: 'https://x.com',
      apiKey: 'sk-plain-secret-123456789',
    })
    const createCall = prisma.modelConfig.create.mock.calls[0][0].data
    expect(createCall.maxTokens).toBeNull()
  })

  it('update 传 maxTokens 时写入该值', async () => {
    prisma.modelConfig.findUnique.mockResolvedValue(modelRecord)
    prisma.modelConfig.update.mockImplementation(({ data }) => ({
      ...modelRecord,
      ...data,
      apiKeyEncrypted: data.apiKeyEncrypted ?? modelRecord.apiKeyEncrypted,
    }))
    await service.update('model-1', { maxTokens: 4096 })
    const updateCall = prisma.modelConfig.update.mock.calls[0][0].data
    expect(updateCall.maxTokens).toBe(4096)
  })
```

- [ ] **Step 2: 运行确认失败（红）**

```bash
cd apps/api && npx jest models.service -t "maxTokens"
```

Expected: 新增 3 个用例 FAIL（create/update 的 data 中无 maxTokens）。

- [ ] **Step 3: 最小实现（绿）**

`models.service.ts` 的 `create()` data 中 `description: dto.description ?? null,` 之后插入：

```ts
        maxTokens: dto.maxTokens ?? null,
```

操作日志 detail（create）增加 maxTokens，改为：

```ts
      detail: {
        protocol: record.protocol,
        modelId: record.modelId,
        baseUrl: record.baseUrl,
        purposes: record.purposes,
        status: record.status,
        maxTokens: record.maxTokens,
      },
```

`update()` 无需改 data（`{ ...rest }` 已透传 maxTokens）；其操作日志 detail 增加：

```ts
        ...(dto.maxTokens !== undefined ? { maxTokens: updated.maxTokens } : {}),
```

- [ ] **Step 4: 运行确认通过（绿）**

```bash
cd apps/api && npx jest models.service
```

Expected: 全部用例 PASS（新增 3 个 + 既有全部）。

- [ ] **Step 5: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/api/src/modules/models/models.service.spec.ts apps/api/src/modules/models/models.service.ts && git commit -m "feat(models): 创建/更新模型透传 maxTokens

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 5: ai.service 统一解析 maxTokens + 调用点改传 undefined（TDD）

**Files:**
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Modify: `apps/api/src/modules/ai/ai.service.ts`

- [ ] **Step 1: 写失败测试**

在 `apps/api/src/modules/ai/ai.service.spec.ts` 的 `生成初稿全部模型失败降级 mock 时记录 partial_success 日志` 用例之后追加 3 个用例（初稿 2 个 + 改写 1 个）：

```ts
    it('生成初稿使用模型绑定的 maxTokens', async () => {
      const realModel = {
        id: 'm-draft-max',
        protocol: 'openai_compatible',
        modelId: 'gpt-4o',
        baseUrl: 'https://api.openai.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-draft-max-abcdefgh'),
        purposes: ['generate_draft'],
        maxTokens: 8192,
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: '真实模型正文' } }] }),
        } as never
      })

      await service.generateArticle(ctx)

      expect(bodies[0]).toContain('"max_tokens":8192')
    })

    it('生成初稿未配置 maxTokens 时回退默认 4000', async () => {
      const realModel = {
        id: 'm-draft-def',
        protocol: 'openai_compatible',
        modelId: 'gpt-4o',
        baseUrl: 'https://api.openai.com/v1',
        apiKeyEncrypted: crypto.encrypt('sk-real-draft-def-abcdefgh'),
        purposes: ['generate_draft'],
      }
      prisma.modelConfig.findMany.mockResolvedValue([realModel])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: '真实模型正文' } }] }),
        } as never
      })

      await service.generateArticle(ctx)

      expect(bodies[0]).toContain('"max_tokens":4000')
    })
```

在 `describe('rewriteArticle', ...)` 内 `改写成功时记录模型请求/响应日志` 用例之后追加：

```ts
    it('改写使用模型绑定的 maxTokens', async () => {
      prisma.modelConfig.findMany.mockResolvedValue([
        {
          id: 'm-rewrite-max',
          protocol: 'openai_compatible',
          modelId: 'rewrite-model',
          baseUrl: 'https://api.example.com/v1',
          apiKeyEncrypted: crypto.encrypt('sk-real-rewrite-max-abcdefgh'),
          purposes: ['rewrite'],
          createdAt: new Date('2026-01-01'),
          maxTokens: 8192,
        },
      ])
      const bodies: string[] = []
      fetchSpy.mockImplementation(async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ''))
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () =>
            JSON.stringify({ choices: [{ message: { content: '# 新标题\n\n正文' } }] }),
        } as never
      })

      await service.rewriteArticle({
        articleId: 'article-1',
        modelId: null,
        style: null,
        materials: [{ title: '素材 A', summary: '摘要', excerpt: '正文摘录', sourceUrl: null }],
        instruction: '精简表达',
        markdown: '# 原文\n\n旧正文',
      })

      expect(bodies[0]).toContain('"max_tokens":8192')
    })
```

- [ ] **Step 2: 运行确认失败（红）**

```bash
cd apps/api && npx jest ai.service -t "maxTokens"
```

Expected: 新增 3 个用例 FAIL（当前请求体 `max_tokens` 为 200000/384000 等硬编码值）。

- [ ] **Step 3: 最小实现（绿）**

`apps/api/src/modules/ai/ai.service.ts`：

(a) `callModelText` 签名与解析。当前签名（含未提交改动的 `maxTokens = 200000`）：

```ts
  private async callModelText(
    model: {
      id: string
      protocol: string
      baseUrl: string
      modelId: string
      apiKeyEncrypted: string
    },
    prompt: string,
    maxTokens = 200000,
    logContext?: ModelCallLogContext,
  ): Promise<string> {
```

改为（model 类型加 maxTokens、参数改可选、开头解析）：

```ts
  private async callModelText(
    model: {
      id: string
      protocol: string
      baseUrl: string
      modelId: string
      apiKeyEncrypted: string
      maxTokens?: number | null
    },
    prompt: string,
    maxTokens?: number,
    logContext?: ModelCallLogContext,
  ): Promise<string> {
    const resolvedMaxTokens = maxTokens ?? model.maxTokens ?? 4000
```

(b) 请求体 `max_tokens: maxTokens` 改为 `max_tokens: resolvedMaxTokens`（该 payload 构造处）：

```ts
            model: model.modelId,
            max_tokens: resolvedMaxTokens,
```

(c) `recordModelCall` detail 中 `maxTokens,` 改为 `maxTokens: resolvedMaxTokens,`（日志记录实际解析值）。

(d) 5 个调用点删除硬编码、改传 undefined（共 6 处）：

- 生成初稿 `callModel`（当前 `callModelText(model, this.buildPrompt(ctx), 200000, {`）：
  `200000` → `undefined`
- 改写 `rewriteArticle`（当前 `callModelText(candidate, prompt, 384000, {`）：
  `384000` → `undefined`
- 摘要 `summarizeMaterial`（当前 `300,` 作为第 3 参）：`300` → `undefined`
- 热点补全 `enrichHotspot`（当前 `callModelText(model, prompt, 4000, {`）：`4000` → `undefined`
- 推荐 `recommendStructuredOpportunities` 内 2 处（当前 `384000`）：均 → `undefined`

- [ ] **Step 4: 运行确认通过（绿）**

```bash
cd apps/api && npx jest ai.service
```

Expected: 全部用例 PASS（新增 3 个 + 既有全部；既有「推荐调用为思考模型预留足够 max_tokens」断言 `"max_tokens":4000`——新逻辑未配置模型回退 4000，仍绿）。

- [ ] **Step 5: 提交（hunk 级暂存，保留 RECOMMENDATION_HOTSPOT_INPUT_LIMIT 改动未暂存）**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && printf 'n\ny\ny\ny\ny\ny\ny\ny\n' | git add -p apps/api/src/modules/ai/ai.service.ts && git add apps/api/src/modules/ai/ai.service.spec.ts && git commit -m "feat(ai): AI 调用改用模型绑定的 maxTokens，未配置回退 4000

Co-Authored-By: Claude <noreply@anthropic.com>"
```

（`git add -p` 交互时：第 1 个 hunk 为 RECOMMENDATION_HOTSPOT_INPUT_LIMIT 50→10 选 n 跳过，其余 callModelText 签名/解析/调用点 hunk 均选 y。hunk 数量与顺序以实际 diff 为准，逐 hunk 确认。）

---

## Task 6: 前端模型管理页加 maxTokens 输入

**Files:**
- Modify: `apps/web/src/pages/ModelPage.vue`

- [ ] **Step 1: 修改脚本**

`import { ... } from 'naive-ui'` 列表增加 `NInputNumber`：

```ts
import {
  NButton,
  NEmpty,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NPopconfirm,
  NSelect,
  NSpin,
} from 'naive-ui'
```

`interface ModelForm` 增加：

```ts
  maxTokens: number | null
```

`form` 初始值 `description: ''` 之后增加：

```ts
  maxTokens: null,
```

`openCreate()` 的 `description: '',` 之后增加：

```ts
    maxTokens: null,
```

`openEdit(item)` 的 `description: item.description ?? '',` 之后增加：

```ts
    maxTokens: item.maxTokens ?? null,
```

- [ ] **Step 2: 修改模板**

`用途（可多选）` 表单项之后、`描述` 之前插入：

```html
        <n-form-item label="Max Tokens（可选）">
          <n-input-number
            v-model:value="form.maxTokens"
            :min="1"
            :max="131072"
            placeholder="留空使用默认 4000"
            style="width: 100%"
          />
        </n-form-item>
```

卡片元信息 `用途：{{ purposesLabel(item.purposes) }}` 之后增加：

```html
            <span>Max Tokens：{{ item.maxTokens ?? '默认 4000' }}</span>
```

- [ ] **Step 3: 类型检查 + 构建**

```bash
npm run build --workspace @vibe-scribe/web
```

Expected: vue-tsc + 构建成功。

- [ ] **Step 4: 提交**

```bash
cd "D:/workspace/claude-code/vibe-scribe" && git add apps/web/src/pages/ModelPage.vue && git commit -m "feat(web): 模型管理页支持配置 Max Tokens

Co-Authored-By: Claude <noreply@anthropic.com>"
```

---

## Task 7: 全量回归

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

Expected: 本功能提交在列；工作区仅剩 RECOMMENDATION_HOTSPOT_INPUT_LIMIT（50→10）未提交改动与既有 untracked（logo.png、crawlers/）。

- [ ] **Step 4: 实测（可选，需真实模型 Key）**

在模型管理页为模型配置 maxTokens，工作台生成初稿，观察操作日志 `detail.request.maxTokens` 为配置值；未配置模型为 4000。

---

## 自检清单（Self-Review）

- 规格覆盖：schema+迁移（Task 1）✅ shared 类型（Task 2）✅ DTO 校验 1~131072（Task 3）✅ models 透传+日志（Task 4）✅ callModelText 解析 + 6 处调用点（Task 5）✅ 前端表单/卡片（Task 6）✅ 全量回归（Task 7）✅。
- 占位符：所有步骤含完整代码与命令，无 TBD/TODO。
- 类型一致性：`resolvedMaxTokens = maxTokens ?? model.maxTokens ?? 4000` 在 Task 5 定义并贯穿请求体与日志；`ModelConfig.maxTokens?: number | null`（shared）与 DTO `maxTokens?: number`、prisma `Int?` 一致；前端 `form.maxTokens: number | null` 与卡片展示 `item.maxTokens ?? '默认 4000'` 一致。
