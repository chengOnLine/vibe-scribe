# AI 起稿风格与模型选择实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让首页和热点雷达通过统一的“AI 起稿”流程，在生成前选择启用的写作风格和可用大模型，并根据素材直接生成并保存文章初稿，同时解除内容策略与写作风格的绑定。

**Architecture:** 新增 `POST /api/workbench/articles/ai-draft` 作为统一编排入口。工作台 service 负责校验配置、解析推荐/热点/素材来源、准备引用、调用既有 `AIService.generateArticle` 并保存生成结果；首页与热点雷达只负责打开共用弹窗、提交来源和配置。内容策略保留内容规则字段，删除 `StrategyPlatformStyle` 关系；文章自身继续保存 `styleId`。

**Tech Stack:** NestJS、Prisma、Vue 3、TypeScript、Naive UI、Vitest、Jest、Prisma migration。

---

## 文件结构与改动边界

### 共享契约

- Modify: `packages/shared/src/types/config.ts` — 删除 `PlatformStyleBinding` 与 `ContentStrategy.platformStyles`。
- Modify: `packages/shared/src/types/workbench.ts` — 增加 AI 起稿请求和返回类型。

### 内容策略解绑

- Modify: `apps/api/src/modules/content-strategies/dto/create-strategy.dto.ts` — 删除平台风格 DTO 字段。
- Modify: `apps/api/src/modules/content-strategies/dto/update-strategy.dto.ts` — 删除平台风格 DTO 字段。
- Delete: `apps/api/src/modules/content-strategies/dto/platform-style.dto.ts` — 不再有策略风格绑定 DTO。
- Modify: `apps/api/src/modules/content-strategies/content-strategies.service.ts` — 删除 include、绑定替换和绑定映射。
- Modify: `apps/api/src/modules/content-strategies/content-strategies.service.spec.ts` — 先补策略不绑定风格的失败测试，再更新原有断言。
- Modify: `apps/web/src/pages/StrategyPage.vue` — 删除风格加载、平台选择、平台风格摘要和提交字段。
- Modify: `apps/api/src/modules/dashboard/dashboard.service.ts` — 旧推荐起创作路径不再 include 或读取 `strategy.platformStyles`；保留旧接口时平台稿件的 `styleId` 置空。
- Modify: `apps/api/prisma/schema.prisma` — 删除策略与风格的多对多关系和 `StrategyPlatformStyle` 模型。
- Create: `apps/api/prisma/migrations/` 下由 `npx prisma migrate dev --name remove_strategy_platform_styles` 生成的 `migration.sql` — 删除关系表。

### 统一 AI 起稿后端

- Create: `apps/api/src/modules/workbench/dto/create-ai-draft.dto.ts` — 来源、风格、模型和补充指令校验。
- Modify: `apps/api/src/modules/workbench/workbench.controller.ts` — 增加 `POST /api/workbench/ai-draft`，放在动态 `:articleId` 路由前。
- Modify: `apps/api/src/modules/workbench/workbench.service.ts` — 实现来源解析、配置校验、素材引用、文章创建和直接保存生成结果。
- Modify: `apps/api/src/modules/workbench/workbench.service.spec.ts` — 覆盖统一编排主流程与失败行为。
- Modify: `apps/api/src/modules/ai/ai.service.ts` — 支持素材正文/摘要/来源上下文，同时保留已有 `materialTitles` 兼容调用。
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts` — 先补素材上下文和策略/风格独立传递测试。

### 前端起稿入口

- Create: `apps/web/src/utils/aiDraft.ts` — 模型用途筛选和来源 payload 的纯函数。
- Create: `apps/web/src/utils/aiDraft.spec.ts` — 模型筛选、提交条件和来源映射测试。
- Create: `apps/web/src/components/common/AiDraftModal.vue` — 共用风格/模型选择弹窗。
- Create: `apps/web/src/components/common/AiDraftModal.spec.ts` — 弹窗必选、加载和提交事件测试。
- Modify: `apps/web/src/services/workbench.api.ts` — 增加统一起稿请求方法。
- Modify: `apps/web/src/pages/HomePage.vue` — “AI 起稿”按钮、弹窗和推荐来源提交。
- Modify: `apps/web/src/pages/HotspotRadarPage.vue` — “AI 起稿”按钮、弹窗和热点来源提交。

### 文档与回归

- Modify: `docs/deliverables/vibe-scribe-api-contract.md` — 记录新接口和策略解绑变化。
- Modify: `e2e/core-flows.spec.ts` — 使用现有串行 fixture，并在 setup 中通过现有 API 创建 active 风格和可用模型，再覆盖首页与热点雷达起稿链路。

---

## Task 1: 先移除内容策略的风格绑定

**Files:**
- Test/Modify: `apps/api/src/modules/content-strategies/content-strategies.service.spec.ts`
- Modify: `apps/api/src/modules/content-strategies/dto/create-strategy.dto.ts`
- Modify: `apps/api/src/modules/content-strategies/dto/update-strategy.dto.ts`
- Delete: `apps/api/src/modules/content-strategies/dto/platform-style.dto.ts`
- Modify: `apps/api/src/modules/content-strategies/content-strategies.service.ts`
- Modify: `packages/shared/src/types/config.ts`

- [ ] **Step 1: 写失败测试，证明策略创建不会写风格绑定**

```ts
it('creates a strategy without reading or writing platform style bindings', async () => {
  prisma.contentStrategy.create.mockResolvedValue(strategyRecord)
  prisma.contentStrategy.findUnique.mockResolvedValue(strategyRecord)

  await service.create({
    name: '开发者内容',
    audience: '初级开发者',
    platformStyles: [{ platform: 'xiaohongshu', styleId: 'style-1' }],
  } as never)

  expect(prisma.strategyPlatformStyle.deleteMany).not.toHaveBeenCalled()
  expect(prisma.strategyPlatformStyle.createMany).not.toHaveBeenCalled()
})
```

- [ ] **Step 2: 运行测试确认 RED**

Run from `apps/api`:

```powershell
npx jest src/modules/content-strategies/content-strategies.service.spec.ts -t "without reading or writing"
```

Expected: FAIL，因为 `create()` 当前仍调用 `replacePlatformStyles()`。

- [ ] **Step 3: 删除绑定实现并更新共享类型**

策略 service 只写策略字段，删除 `strategyInclude.platformStyles`、`replacePlatformStyles()`、相关导入和 `mapStrategy()` 绑定转换；DTO 删除 `platformStyles` 字段，删除 `platform-style.dto.ts`。共享类型改为：

```ts
export interface ContentStrategy {
  id: string
  name: string
  industry: string
  description?: string | null
  audience: string
  businessGoal?: string | null
  painPoints?: string | null
  angles?: string | null
  tone?: string | null
  includeKeywords?: string[] | null
  excludeKeywords?: string[] | null
  relevanceMode: StrategyRelevanceMode
  status: CommonConfigStatus
  isCurrent: boolean
  createdAt: string
  updatedAt: string
}
```

保留策略字段、当前策略和关键词规则测试，删除原有平台风格绑定断言。

- [ ] **Step 4: 运行策略测试确认 GREEN**

```powershell
npx jest src/modules/content-strategies/content-strategies.service.spec.ts
```

Expected: PASS。

- [ ] **Step 5: 提交策略解绑**

```powershell
git add apps/api/src/modules/content-strategies packages/shared/src/types/config.ts
git commit -m "feat(策略): 移除内容策略与写作风格绑定" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 2: 删除 Prisma 关系并修复旧推荐创建路径

**Files:**
- Test/Modify: `apps/api/src/modules/dashboard/dashboard.service.spec.ts`
- Modify: `apps/api/src/modules/dashboard/dashboard.service.ts`
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/` 下由 Prisma 生成的 `migration.sql`

- [ ] **Step 1: 写失败测试**

断言旧推荐路径的策略查询不再包含 `platformStyles`，旧平台稿件仍创建但 `styleId` 为 `null`：

```ts
expect(prisma.creationOpportunity.findUnique).toHaveBeenCalledWith(
  expect.objectContaining({
    include: expect.objectContaining({ strategy: true }),
  }),
)
expect(prisma.articleVariant.createMany).toHaveBeenCalledWith({
  data: expect.arrayContaining([expect.objectContaining({ styleId: null })]),
})
```

- [ ] **Step 2: 验证 RED**

```powershell
npx jest src/modules/dashboard/dashboard.service.spec.ts -t "without.*style"
```

Expected: FAIL，因为当前 service 读取 `strategy.platformStyles`。

- [ ] **Step 3: 删除 Prisma 关系并修改 service**

从 schema 删除 `ContentStrategy.platformStyles`、`StyleProfile.platformStrategies` 和整个 `StrategyPlatformStyle` 模型；dashboard 查询改为 `strategy: true`，删除 `styleByPlatform`，保留平台稿件但全部使用 `styleId: null`。

停止 API dev server 后执行：

```powershell
Set-Location apps/api
npx prisma migrate dev --name remove_strategy_platform_styles
npx prisma generate
```

Expected: 新 migration 删除 `strategy_platform_styles` 表；文章和风格记录保留。

- [ ] **Step 4: 验证 GREEN 与构建**

```powershell
npx jest src/modules/dashboard/dashboard.service.spec.ts
npx nest build
```

Expected: PASS。

- [ ] **Step 5: 提交数据库变更**

```powershell
git add apps/api/prisma/schema.prisma apps/api/prisma/migrations apps/api/src/modules/dashboard
git commit -m "chore(数据库): 删除策略风格绑定表" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 3: 增加 AI 起稿共享契约与后端 DTO

**Files:**
- Modify: `packages/shared/src/types/workbench.ts`
- Create: `apps/api/src/modules/workbench/dto/create-ai-draft.dto.ts`
- Create: `apps/api/src/modules/workbench/dto/create-ai-draft.dto.spec.ts`

- [ ] **Step 1: 写失败 DTO 测试**

```ts
it('accepts an AI draft request with a recommendation source', async () => {
  const dto = plainToInstance(CreateAiDraftDto, {
    recommendationId: 'opp-1',
    styleId: 'style-1',
    modelId: 'model-1',
  })
  const errors = await validate(dto)
  expect(errors).toHaveLength(0)
})
```

同时测试空 `styleId` 和空 `modelId` 产生校验错误。

- [ ] **Step 2: 验证 RED**

```powershell
npx jest src/modules/workbench/dto/create-ai-draft.dto.spec.ts
```

Expected: FAIL，因为 DTO 文件不存在。

- [ ] **Step 3: 实现 DTO 与 shared 类型**

```ts
export class CreateAiDraftDto {
  @IsOptional() @IsString() recommendationId?: string
  @IsOptional() @IsArray() @ArrayUnique() @IsString({ each: true }) hotspotIds?: string[]
  @IsOptional() @IsArray() @ArrayUnique() @IsString({ each: true }) materialIds?: string[]
  @IsString() @IsNotEmpty() styleId!: string
  @IsString() @IsNotEmpty() modelId!: string
  @IsOptional() @IsString() instruction?: string
}
```

在 `packages/shared/src/types/workbench.ts` 增加：

```ts
export interface CreateAiDraftPayload {
  recommendationId?: string
  hotspotIds?: string[]
  materialIds?: string[]
  styleId: string
  modelId: string
  instruction?: string
}

export interface AiDraftResult {
  articleId: string
  materialIds: string[]
  generationTraceId: string
  degraded: boolean
}
```

- [ ] **Step 4: 验证 GREEN 与 shared 构建**

```powershell
npx jest src/modules/workbench/dto/create-ai-draft.dto.spec.ts
npm test --workspace @vibe-scribe/shared
npm run build --workspace @vibe-scribe/shared
```

Expected: PASS。

- [ ] **Step 5: 提交共享契约**

```powershell
git add packages/shared/src apps/api/src/modules/workbench/dto/create-ai-draft.dto.ts apps/api/src/modules/workbench/dto/create-ai-draft.dto.spec.ts
git commit -m "feat(工作台): 增加 AI 起稿请求契约" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 4: 实现统一后端起稿编排与素材上下文

**Files:**
- Test/Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Modify: `apps/api/src/modules/ai/ai.service.ts`
- Test/Modify: `apps/api/src/modules/workbench/workbench.service.spec.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.ts`
- Modify: `apps/api/src/modules/workbench/workbench.controller.ts`

- [ ] **Step 1: 写失败 AI prompt 测试**

```ts
it('includes material context while keeping strategy and style prompts separate', async () => {
  await service.generateArticle({
    articleId: 'article-1', title: '标题', materialTitles: '素材标题',
    materialContext: '素材标题\n摘要：已确认摘要\n正文：已确认正文\n来源：https://example.com',
    strategyPrompt: '策略：面向初级开发者；建议角度：实操',
    stylePrompt: '风格：结论先行，像同事交流', modelId: 'model-1',
  })
  expect(capturedPrompt).toContain('已确认正文')
  expect(capturedPrompt).toContain('策略：面向初级开发者')
  expect(capturedPrompt).toContain('风格：结论先行')
})
```

- [ ] **Step 2: 写失败统一起稿测试**

```ts
it('creates and generates a draft from a recommendation using the selected style and model', async () => {
  prisma.styleProfile.findUnique.mockResolvedValue(activeStyle)
  prisma.modelConfig.findUnique.mockResolvedValue(activeGenerateModel)
  prisma.creationOpportunity.findUnique.mockResolvedValue(opportunityWithHotspots)
  prisma.material.findFirst.mockResolvedValue(null)
  prisma.material.create.mockResolvedValue(materialRecord)
  prisma.article.create.mockResolvedValue(articleRecord)
  prisma.articleMaterial.create.mockResolvedValue(articleMaterialRecord)
  ai.generateArticle.mockResolvedValue({
    title: '生成标题', body: '# 生成正文', summary: '摘要', keywords: ['关键词'],
    modelConfigId: 'model-1', degraded: false,
  })
  prisma.generationTrace.create.mockResolvedValue(traceRecord)
  prisma.articleVersion.create.mockResolvedValue(versionRecord)

  const result = await service.createAiDraft({
    recommendationId: 'opp-1', styleId: 'style-1', modelId: 'model-1',
  })

  expect(ai.generateArticle).toHaveBeenCalledWith(expect.objectContaining({
    stylePrompt: activeStyle.prompt, modelId: 'model-1',
  }))
  expect(prisma.article.update).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ body: '# 生成正文', styleId: 'style-1', status: 'draft' }),
  }))
  expect(result).toEqual(expect.objectContaining({ articleId: articleRecord.id, degraded: false }))
})
```

再增加停用风格、用途不匹配模型、未知来源和 AI 抛错不更新正文四个用例。

- [ ] **Step 3: 验证 RED**

```powershell
npx jest src/modules/ai/ai.service.spec.ts -t "material context"
npx jest src/modules/workbench/workbench.service.spec.ts -t "selected style and model"
```

Expected: FAIL，因为 `materialContext` 与 `createAiDraft` 尚不存在。

- [ ] **Step 4: 实现最小后端流程**

在 `GenerateArticleContext` 增加 `materialContext?: string`，`buildPrompt()` 使用 `materialContext ?? materialTitles`。在 `WorkbenchService` 增加 `createAiDraft(dto)`、`resolveAiDraftSource()`、`ensureAiDraftMaterials()` 和模型/风格校验：

```ts
const purposes = Array.isArray(model.purposes) ? model.purposes : []
if (
  model.status !== CommonConfigStatus.Active ||
  (!purposes.includes(ModelPurpose.GenerateDraft) &&
    !purposes.includes(ModelPurpose.General))
) {
  throw new BadRequestException({ message: '所选模型不可用于 AI 起稿', field: 'modelId' })
}
```

流程必须先校验配置，再解析推荐/热点/素材并去重准备素材；创建文章时保存 `styleId`、推荐策略/角度和正确的 `sourceMode`；调用既有 `generateDraft()` 写 trace/version，再把生成的 title/body/summary/keywords 完整更新到文章并返回 `AiDraftResult`。AI 调用不放在数据库事务中；失败时保留素材引用但不更新正文。素材上下文读取标题、摘要或 description、body 截断片段、originalUrl，并传给 AI prompt。

- [ ] **Step 5: 暴露 controller 路由**

在动态 `:articleId` 路由前加入：

```ts
@Post('ai-draft')
createAiDraft(@Body() dto: CreateAiDraftDto) {
  return this.service.createAiDraft(dto)
}
```

- [ ] **Step 6: 验证 GREEN 与 API 构建**

```powershell
npx jest src/modules/ai/ai.service.spec.ts src/modules/workbench/workbench.service.spec.ts
npx nest build
```

Expected: PASS；生成结果包含正文、版本和 trace，错误路径不覆盖正文。

- [ ] **Step 7: 提交统一后端流程**

```powershell
git add apps/api/src/modules/ai apps/api/src/modules/workbench
git commit -m "feat(工作台): 根据选定风格和模型直接起稿" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 5: 实现前端共用起稿弹窗

**Files:**
- Create/Test: `apps/web/src/utils/aiDraft.ts`, `apps/web/src/utils/aiDraft.spec.ts`
- Create/Test: `apps/web/src/components/common/AiDraftModal.vue`, `apps/web/src/components/common/AiDraftModal.spec.ts`
- Modify: `apps/web/src/services/workbench.api.ts`

- [ ] **Step 1: 写失败模型筛选测试**

```ts
it('keeps only active models that support draft generation', () => {
  expect(filterDraftModels([
    { id: 'draft', status: 'active', purposes: ['generate_draft'] },
    { id: 'general', status: 'active', purposes: ['general'] },
    { id: 'rewrite', status: 'active', purposes: ['rewrite'] },
    { id: 'disabled', status: 'disabled', purposes: ['general'] },
  ]).map((model) => model.id)).toEqual(['draft', 'general'])
})
```

- [ ] **Step 2: 验证 RED**

```powershell
npm test --workspace @vibe-scribe/web -- aiDraft.spec.ts
```

Expected: FAIL，因为 helper 不存在。

- [ ] **Step 3: 实现 helper、API 方法和弹窗**

```ts
export function filterDraftModels(models: ModelConfig[]) {
  return models.filter((model) => {
    if (model.status !== 'active') return false
    const purposes = model.purposes ?? []
    return purposes.includes(ModelPurpose.GenerateDraft) || purposes.includes(ModelPurpose.General)
  })
}
```

`workbenchApi` 增加：

```ts
createAiDraft: (payload: CreateAiDraftPayload) =>
  http.post<AiDraftResult>('/workbench/articles/ai-draft', payload),
```

`AiDraftModal.vue` 接收 `show`、`sourceLabel`、`sourceCount`、`submitting`，发出 `update:show` 和 `submit`；打开时请求 active styles/models，风格和模型均必选，确认按钮使用 `:disabled="!styleId || !modelId"`。提交只发出配置，由父页面调用 API；失败时父页面不关闭弹窗。

- [ ] **Step 4: 写弹窗行为测试并确认 GREEN**

测试确认按钮禁用、选齐后发出 submit、提交中 loading、配置为空时显示管理入口：

```powershell
npm test --workspace @vibe-scribe/web -- aiDraft.spec.ts AiDraftModal.spec.ts
```

Expected: PASS。

- [ ] **Step 5: 提交弹窗**

```powershell
git add apps/web/src/utils/aiDraft.ts apps/web/src/utils/aiDraft.spec.ts apps/web/src/components/common/AiDraftModal.vue apps/web/src/components/common/AiDraftModal.spec.ts apps/web/src/services/workbench.api.ts
git commit -m "feat(web): 增加 AI 起稿配置弹窗" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 6: 接入首页、热点雷达并清理策略页面

**Files:**
- Create/Test: `apps/web/src/pages/HomePage.spec.ts`
- Create/Test: `apps/web/src/pages/HotspotRadarPage.spec.ts`
- Modify: `apps/web/src/pages/HomePage.vue`
- Modify: `apps/web/src/pages/HotspotRadarPage.vue`
- Modify: `apps/web/src/pages/StrategyPage.vue`

- [ ] **Step 1: 写失败页面测试**

```ts
expect(wrapper.getByRole('button', { name: 'AI 起稿' })).toBeTruthy()
expect(wrapper.text()).not.toContain('引用到工作台')
expect(workbenchApi.createAiDraft).toHaveBeenCalledWith({
  hotspotIds: ['hotspot-1', 'hotspot-2'], styleId: 'style-1', modelId: 'model-1',
})
```

策略页面同时断言提交 payload 不包含 `platformStyles`。

- [ ] **Step 2: 验证 RED**

```powershell
npm test --workspace @vibe-scribe/web -- HomePage.spec.ts HotspotRadarPage.spec.ts
```

Expected: FAIL，因为现有按钮仍使用旧文字和旧接口。

- [ ] **Step 3: 接入两个入口并清理策略页面**

首页打开弹窗时保存 `recommendationId`；热点雷达打开弹窗时保存当前 `selectedIds`。确认时调用：

```ts
const res = await workbenchApi.createAiDraft({
  recommendationId: aiDraftRecommendationId.value ?? undefined,
  hotspotIds: aiDraftHotspotIds.value,
  ...config,
})
window.open(`/workbench/${res.data.articleId}`, '_blank')
```

成功后关闭弹窗并清除热点选择，失败只提示错误并保持弹窗和选择。模板统一使用：

```vue
<n-button type="primary" @click="openAiDraft">AI 起稿</n-button>
<AiDraftModal v-model:show="aiDraftVisible" :source-count="sourceCount" :submitting="aiDraftSubmitting" @submit="submitAiDraft" />
```

删除旧 `dashboardApi.startWriting`/`hotspotApi.citeToWorkbench` 的页面调用；策略页面删除 `styleApi`、平台选项、绑定 state、绑定摘要和提交字段。

- [ ] **Step 4: 验证 GREEN 与 web 构建**

```powershell
npm test --workspace @vibe-scribe/web -- HomePage.spec.ts HotspotRadarPage.spec.ts aiDraft.spec.ts AiDraftModal.spec.ts
npm run build --workspace @vibe-scribe/web
```

Expected: PASS，前端不再引用 `ContentStrategy.platformStyles`。

- [ ] **Step 5: 提交入口接入**

```powershell
git add apps/web/src/pages/HomePage.vue apps/web/src/pages/HotspotRadarPage.vue apps/web/src/pages/StrategyPage.vue
git commit -m "feat(web): 首页与热点雷达统一 AI 起稿" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 7: 更新 API 文档、E2E 与全量回归

**Files:**
- Modify: `docs/deliverables/vibe-scribe-api-contract.md`
- Modify: `e2e/core-flows.spec.ts`

- [ ] **Step 1: 更新 API contract**

记录 `POST /api/workbench/articles/ai-draft` 的请求、返回和错误示例，并明确策略不再接受 `platformStyles`；风格由文章 `styleId` 保存；模型由 `GenerationTrace.modelConfigId` 追踪。

- [ ] **Step 2: 写失败 E2E 场景**

新增串行场景：setup 通过现有配置 API 创建 active 风格和用途为 `generate_draft` 的模型；从首页点击 `AI 起稿`，选择配置，确认后进入工作台并断言文章状态为草稿且正文非空；再从热点雷达选择热点完成同样流程。

```ts
await page.getByRole('button', { name: 'AI 起稿' }).first().click()
await page.getByLabel('写作风格').click()
await page.getByLabel('大模型').click()
await page.getByRole('button', { name: '开始生成' }).click()
await expect(page).toHaveURL(/\/workbench\//)
```

- [ ] **Step 3: 运行 focused 回归**

```powershell
npm run build --workspace @vibe-scribe/shared
Set-Location apps/api
npx jest src/modules/content-strategies src/modules/dashboard src/modules/ai src/modules/workbench
npx nest build
Set-Location ../..
npm test --workspace @vibe-scribe/web
npm run build --workspace @vibe-scribe/web
```

Expected: 全部 PASS。

- [ ] **Step 4: 运行 E2E 与全量测试**

```powershell
npm run test:e2e
npm test
```

Expected: 两条入口均能弹窗选配置并进入已有工作台文章；全量测试通过。

- [ ] **Step 5: 检查并提交文档与 E2E**

```powershell
git status --short
git add docs/deliverables/vibe-scribe-api-contract.md e2e/core-flows.spec.ts
git commit -m "test(创作): 覆盖 AI 起稿完整链路" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

只提交计划涉及的文件，保留用户已有的 `apps/web/public/logo.png` 和 `crawlers/` 未跟踪改动。

## 完成检查

- [ ] 每个新增后端行为都有先失败后通过的 Jest 测试。
- [ ] 每个新增前端 helper/组件行为都有先失败后通过的 Vitest 测试。
- [ ] 内容策略 API、共享类型、页面和 Prisma 关系均不再包含策略风格绑定。
- [ ] 首页和热点雷达均显示并执行“AI 起稿”。
- [ ] AI 起稿强制选择 active 风格与支持 `generate_draft/general` 的 active 模型。
- [ ] 生成结果写入文章正文、状态、风格、版本和 trace，素材引用可追溯。
- [ ] shared、API、web、E2E 和全量测试完成验证。
