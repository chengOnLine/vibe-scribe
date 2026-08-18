# 首页 AI 内容推荐提示词优化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 扩大首页推荐热点覆盖面，并把完整策略和精选热点字段写入提示词，要求 AI 生成独立的新选题标题。

**Architecture:** Dashboard 负责读取最多 200 条热点、按策略相关性排序、必要时补采并选出最多 50 条来源多样的 AI 输入；AIService 负责统一格式化策略与热点上下文，并复用到结构化和行式推荐入口。保持数据库、推荐响应、模型路由和持久化逻辑不变。

**Tech Stack:** NestJS、TypeScript、Prisma、Jest、`@vibe-scribe/shared`

---

## 文件结构

- 修改 `apps/api/src/modules/dashboard/dashboard.service.ts`：候选池常量、补采阈值、排序、来源多样性选择和完整字段映射。
- 修改 `apps/api/src/modules/dashboard/dashboard.service.spec.ts`：候选规模、补采条件、来源比例和字段映射测试。
- 修改 `apps/api/src/modules/ai/ai.service.ts`：扩展推荐输入类型、热点输入上限和统一提示词格式化。
- 修改 `apps/api/src/modules/ai/ai.service.spec.ts`：完整提示词、50 条热点、摘要截断及禁止原文链接/正文测试。

### Task 1: 为 Dashboard 候选选择和字段映射编写失败测试

**Files:**
- Modify: `apps/api/src/modules/dashboard/dashboard.service.spec.ts`
- Test: `apps/api/src/modules/dashboard/dashboard.service.spec.ts`

- [ ] **Step 1: 补全测试策略字段**

把测试中的 `currentStrategy` 补全为生产模型可用字段：

```ts
const currentStrategy = {
  id: 'strategy-1',
  name: 'AI 开发者热点行动指南',
  industry: '软件与互联网',
  description: '帮助开发者判断 AI 工具是否值得采用',
  audience: '初级开发者',
  businessGoal: '建立专业影响力',
  painPoints: '工具变化快，缺少低成本验证方法',
  angles: '开发者影响 / 可执行实验',
  tone: '专业、清晰、可执行',
  includeKeywords: ['Claude Code', 'AI 代理', 'Codex', 'Cursor'],
  excludeKeywords: ['国际政治'],
  relevanceMode: 'standard',
  isCurrent: true,
  status: 'active',
}
```

- [ ] **Step 2: 增加“最多读取 200 条、最多传 50 条”测试**

创建 60 条同一来源和 40 条第二来源的相关热点，调用 `refreshRecommendations` 后断言：

```ts
expect(prisma.hotspot.findMany).toHaveBeenCalledWith({
  where: { status: 'active' },
  orderBy: { createdAt: 'desc' },
  take: 200,
})

const aiInput = ai.recommendStructuredOpportunities.mock.calls[0][0]
expect(aiInput.hotspots).toHaveLength(50)
expect(aiInput.hotspots.filter((item: any) => item.sourceText === '来源一')).toHaveLength(30)
expect(aiInput.hotspots.filter((item: any) => item.sourceText === '来源二')).toHaveLength(20)
```

测试数据必须让来源一的热点先排在前面，以证明服务会从第 51 条之后补入第二来源热点，而不是简单 `slice(0, 50)`。

- [ ] **Step 3: 增加补采阈值测试**

提供 29 条策略相关热点、至少两个来源，断言调用一次：

```ts
expect(hotspotsService.collect).toHaveBeenCalledWith(
  {},
  { skipEnrich: true, actorType: OperationActorType.System },
)
```

再提供 30 条相关热点但只有一个来源，断言同样补采。已有“无热点”测试继续保留。

- [ ] **Step 4: 扩展完整字段映射断言**

在现有 `refreshRecommendations persists AI opportunities...` 测试中断言：

```ts
expect(ai.recommendStructuredOpportunities).toHaveBeenCalledWith(
  expect.objectContaining({
    strategy: expect.objectContaining({
      id: currentStrategy.id,
      name: currentStrategy.name,
      industry: currentStrategy.industry,
      description: currentStrategy.description,
      audience: currentStrategy.audience,
      businessGoal: currentStrategy.businessGoal,
      painPoints: currentStrategy.painPoints,
      angles: currentStrategy.angles,
      tone: currentStrategy.tone,
      includeKeywords: currentStrategy.includeKeywords,
      excludeKeywords: currentStrategy.excludeKeywords,
      relevanceMode: currentStrategy.relevanceMode,
    }),
    hotspots: expect.arrayContaining([
      expect.objectContaining({
        id: 'h1',
        title: 'Claude Code 发布新能力',
        keyword: 'Claude Code',
        keywords: ['Claude Code'],
        summary: 'Claude Code 新能力摘要',
        sourceId: 'source-1',
        sourceText: '掘金',
        heatScore: 90,
        collectedAt: '2026-08-11T00:00:00.000Z',
      }),
    ]),
  }),
)
expect(ai.recommendStructuredOpportunities.mock.calls[0][0].hotspots[0]).not.toHaveProperty('content')
expect(ai.recommendStructuredOpportunities.mock.calls[0][0].hotspots[0]).not.toHaveProperty('sourceUrl')
```

- [ ] **Step 5: 运行 Dashboard 定向测试并确认 RED**

Run:

```bash
cd apps/api && npx jest src/modules/dashboard/dashboard.service.spec.ts --runInBand
```

Expected: FAIL，失败原因包括查询仍为 `take: 30`、补采阈值仍为 3、AI 输入没有完整字段且没有来源多样性选择。

### Task 2: 实现 Dashboard 候选选择和完整映射

**Files:**
- Modify: `apps/api/src/modules/dashboard/dashboard.service.ts`
- Test: `apps/api/src/modules/dashboard/dashboard.service.spec.ts`

- [ ] **Step 1: 添加集中常量**

在现有 Dashboard 常量旁增加：

```ts
const HOTSPOT_CANDIDATE_POOL_LIMIT = 200
const MIN_RELEVANT_HOTSPOTS = 30
const AI_HOTSPOT_LIMIT = 50
const MAX_SINGLE_SOURCE_RATIO = 0.6
```

- [ ] **Step 2: 修改候选查询与排序**

候选查询改为：

```ts
private loadCandidateHotspots() {
  return this.prisma.hotspot.findMany({
    where: { status: 'active' },
    orderBy: { createdAt: 'desc' },
    take: HOTSPOT_CANDIDATE_POOL_LIMIT,
  })
}
```

在 `filterRelevantHotspots` 的排序比较器中保留相关性和热度排序，并增加最终入库时间比较：

```ts
const heatDifference = (b.hotspot.heatScore ?? 0) - (a.hotspot.heatScore ?? 0)
if (heatDifference !== 0) return heatDifference
return b.hotspot.createdAt.getTime() - a.hotspot.createdAt.getTime()
```

- [ ] **Step 3: 实现来源多样性选择**

添加私有方法。先取前 50 条；若单一来源超过 30 条，则从未选候选中按原排序寻找其他来源，替换已选列表中排名最靠后的主来源热点，直到达到 60% 上限或没有替代热点：

```ts
private selectHotspotsForAi(hotspots: any[]) {
  const selected = hotspots.slice(0, AI_HOTSPOT_LIMIT)
  if (selected.length < AI_HOTSPOT_LIMIT) return selected

  const maxPerSource = Math.floor(AI_HOTSPOT_LIMIT * MAX_SINGLE_SOURCE_RATIO)
  const remaining = hotspots.slice(AI_HOTSPOT_LIMIT)
  const sourceCount = (items: any[], sourceId: string) =>
    items.filter((item) => item.sourceId === sourceId).length

  for (const sourceId of new Set(selected.map((item) => item.sourceId).filter(Boolean))) {
    while (sourceCount(selected, sourceId) > maxPerSource) {
      const replacementIndex = remaining.findIndex(
        (item) => item.sourceId && item.sourceId !== sourceId,
      )
      if (replacementIndex < 0) break
      let selectedIndex = -1
      for (let index = selected.length - 1; index >= 0; index -= 1) {
        if (selected[index].sourceId === sourceId) {
          selectedIndex = index
          break
        }
      }
      if (selectedIndex < 0) break
      selected[selectedIndex] = remaining.splice(replacementIndex, 1)[0]
    }
  }
  return selected
}
```

- [ ] **Step 4: 修改补采条件和 AI 输入映射**

把阈值判断改为：

```ts
if (hotspots.length < MIN_RELEVANT_HOTSPOTS || sourceCount < 2) {
```

补采完成后调用 `selectHotspotsForAi(hotspots)`，并向 AI 映射：

```ts
const aiHotspots = this.selectHotspotsForAi(hotspots)
const recommendation = await this.ai.recommendStructuredOpportunities({
  strategy: strategy
    ? {
        id: strategy.id,
        name: strategy.name,
        industry: strategy.industry,
        description: strategy.description,
        audience: strategy.audience,
        businessGoal: strategy.businessGoal,
        painPoints: strategy.painPoints,
        angles: strategy.angles,
        tone: strategy.tone,
        includeKeywords: strategy.includeKeywords,
        excludeKeywords: strategy.excludeKeywords,
        relevanceMode: strategy.relevanceMode,
      }
    : null,
  hotspots: aiHotspots.map((item) => ({
    id: item.id,
    title: item.title,
    keyword: item.keyword,
    keywords: item.keywords,
    summary: item.summary,
    sourceText: item.sourceText,
    heatScore: item.heatScore,
    collectedAt: item.collectedAt,
  })),
  limit,
})
```

用于校验模型热点 ID 的 `byId` 仍基于全部已筛选热点，避免改变现有持久化逻辑。

- [ ] **Step 5: 运行 Dashboard 测试并确认 GREEN**

Run:

```bash
cd apps/api && npx jest src/modules/dashboard/dashboard.service.spec.ts --runInBand
```

Expected: PASS。

- [ ] **Step 6: 提交 Dashboard 改动**

```bash
git add apps/api/src/modules/dashboard/dashboard.service.ts apps/api/src/modules/dashboard/dashboard.service.spec.ts
git commit -m "feat(推荐): 扩大首页热点候选范围" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

### Task 3: 为完整推荐提示词编写失败测试

**Files:**
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Test: `apps/api/src/modules/ai/ai.service.spec.ts`

- [ ] **Step 1: 增加完整策略和热点上下文测试**

配置真实 `recommend_opportunities` 测试模型，捕获请求体并让模型返回 `{"items":[]}`。先用变量保存带有明确排除字段的数据库热点，以避免对象字面量的 excess-property 类型检查：

```ts
const hotspotWithExcludedFields = {
  id: 'h1',
  title: 'Cursor 发布新版本',
  keyword: 'Cursor',
  keywords: ['Cursor', 'AI 编程'],
  summary: '新版本调整了代理工作流。',
  sourceId: 'source-1',
  sourceText: '掘金',
  sourceUrl: 'https://must-not-appear.example/article',
  content: '正文绝不能进入推荐提示词',
  heatScore: 92,
  collectedAt: '2026-08-18T08:00:00.000Z',
}

await service.recommendStructuredOpportunities({
  strategy: {
    id: 's1',
    name: 'AI 开发者热点行动指南',
    industry: '软件与互联网',
    description: '帮助开发者判断 AI 工具价值',
    audience: '前端开发新手',
    businessGoal: '建立专业影响力',
    painPoints: '工具更新快，缺少验证方法',
    angles: '开发者影响 / 可执行实验',
    tone: '专业、清晰、可执行',
    includeKeywords: ['Codex', 'AI 代理'],
    excludeKeywords: ['国际政治'],
    relevanceMode: 'standard',
  },
  hotspots: [hotspotWithExcludedFields],
  limit: 5,
})
```

断言 prompt 包含全部策略中文标签和值，以及热点标题、关键词、摘要、来源、热度和采集时间；断言不包含 `must-not-appear.example` 和“正文绝不能进入推荐提示词”。

- [ ] **Step 2: 增加新标题规则测试**

断言 prompt 明确包含以下语义：

```ts
expect(prompt).toContain('不得逐字复用任一热点标题')
expect(prompt).toContain('不得只在热点标题前后添加')
expect(prompt).toContain('目标受众')
expect(prompt).toContain('独特切入点')
```

同时保留只能使用给定热点 ID、每个推荐引用 1–3 个热点及只输出 JSON 的断言。

- [ ] **Step 3: 增加 50 条输入上限测试**

传入 51 条带不同 ID 的热点，断言 prompt 包含第 50 条 ID，不包含第 51 条 ID：

```ts
expect(prompt).toContain('hotspot-50')
expect(prompt).not.toContain('hotspot-51')
```

- [ ] **Step 4: 增加摘要清理与截断测试**

传入含连续空白且超过 1000 个字符的摘要，断言 prompt 包含清理后的 1000 字加省略号，不包含完整原始摘要：

```ts
expect(prompt).toContain(`${'摘'.repeat(1000)}…`)
expect(prompt).not.toContain('摘'.repeat(1001))
```

- [ ] **Step 5: 运行 AI 定向测试并确认 RED**

Run:

```bash
cd apps/api && npx jest src/modules/ai/ai.service.spec.ts --runInBand
```

Expected: FAIL，失败原因是输入类型缺少字段、结构化入口仍只取 `limit * 2` 条热点、提示词缺少完整上下文和标题规则。

### Task 4: 实现统一推荐提示词

**Files:**
- Modify: `apps/api/src/modules/ai/ai.service.ts`
- Test: `apps/api/src/modules/ai/ai.service.spec.ts`

- [ ] **Step 1: 扩展推荐输入类型和常量**

将接口扩展为全部可选业务字段，保持旧调用兼容：

```ts
export interface RecommendOpportunitiesInput {
  strategy?: {
    id?: string
    name?: string
    industry?: string | null
    description?: string | null
    audience?: string | null
    businessGoal?: string | null
    painPoints?: string | null
    angles?: string | null
    tone?: string | null
    includeKeywords?: unknown
    excludeKeywords?: unknown
    relevanceMode?: string | null
  } | null
  hotspots: {
    id: string
    title: string
    keyword?: string | null
    keywords?: unknown
    summary?: string | null
    sourceText?: string | null
    heatScore?: number | null
    collectedAt?: string | null
  }[]
  limit?: number
}

const RECOMMENDATION_HOTSPOT_INPUT_LIMIT = 50
const HOTSPOT_SUMMARY_LIMIT = 1000
```

- [ ] **Step 2: 添加安全格式化方法**

实现以下私有方法：

```ts
private formatPromptValue(value: unknown, fallback = '未设置') {
  if (typeof value === 'string' && value.trim()) return value.trim()
  return fallback
}

private formatPromptKeywords(value: unknown) {
  if (!Array.isArray(value)) return '未设置'
  const items = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
  return items.length ? items.join('、') : '未设置'
}

private formatHotspotSummary(summary: string | null | undefined) {
  const normalized = summary?.replace(/\s+/g, ' ').trim() ?? ''
  if (!normalized) return '未提供'
  return normalized.length > HOTSPOT_SUMMARY_LIMIT
    ? `${normalized.slice(0, HOTSPOT_SUMMARY_LIMIT)}…`
    : normalized
}
```

- [ ] **Step 3: 实现共享策略与热点上下文**

添加 `buildRecommendationContext`，输出明确的中文区块：

```ts
private buildRecommendationContext(
  strategy: RecommendOpportunitiesInput['strategy'],
  hotspots: RecommendOpportunitiesInput['hotspots'],
) {
  const strategyLines = [
    `策略名称：${this.formatPromptValue(strategy?.name, '通用')}`,
    `行业：${this.formatPromptValue(strategy?.industry)}`,
    `策略说明：${this.formatPromptValue(strategy?.description)}`,
    `目标受众：${this.formatPromptValue(strategy?.audience)}`,
    `业务目标：${this.formatPromptValue(strategy?.businessGoal)}`,
    `受众痛点：${this.formatPromptValue(strategy?.painPoints)}`,
    `建议角度：${this.formatPromptValue(strategy?.angles)}`,
    `表达语气：${this.formatPromptValue(strategy?.tone)}`,
    `包含关键词：${this.formatPromptKeywords(strategy?.includeKeywords)}`,
    `排除关键词：${this.formatPromptKeywords(strategy?.excludeKeywords)}`,
    `相关性模式：${this.formatPromptValue(strategy?.relevanceMode)}`,
  ]
  const hotspotBlocks = hotspots.map((hotspot, index) => [
    `热点 ${index + 1}`,
    `- ID：${hotspot.id}`,
    `- 标题：${hotspot.title}`,
    `- 主关键词：${this.formatPromptValue(hotspot.keyword, '未提供')}`,
    `- 关键词：${this.formatPromptKeywords(hotspot.keywords).replace('未设置', '未提供')}`,
    `- 摘要：${this.formatHotspotSummary(hotspot.summary)}`,
    `- 来源：${this.formatPromptValue(hotspot.sourceText, '未提供')}`,
    `- 热度：${hotspot.heatScore ?? '未提供'}`,
    `- 采集时间：${this.formatPromptValue(hotspot.collectedAt, '未提供')}`,
  ].join('\n'))
  return [`【当前内容策略】`, ...strategyLines, `【候选热点】`, ...hotspotBlocks].join('\n')
}
```

- [ ] **Step 4: 重写结构化提示词**

`recommendStructuredOpportunities` 固定最多取 50 条：

```ts
const hotspots = input.hotspots.slice(0, RECOMMENDATION_HOTSPOT_INPUT_LIMIT)
```

`buildRecommendationPrompt` 使用共享上下文并加入完整约束：

```ts
return [
  `你是内容选题策划助手。请根据当前内容策略和候选热点，生成 ${limit} 个可执行的创作角度。`,
  this.buildRecommendationContext(strategy, hotspots),
  '【创作要求】',
  '1. title 必须是面向目标受众重新创作的全新选题标题，不是热点原文标题。',
  '2. 不得逐字复用任一热点标题，也不得只在热点标题前后添加“解读”“分析”“如何看”等简单前后缀。',
  '3. 标题应体现目标受众、内容价值或独特切入点；angle 描述具体创作切口，不得与 title 重复。',
  '4. 推荐理由必须说明匹配了哪些策略字段和热点依据。',
  '5. 每个角度关联 1-3 个热点；只能使用给定热点 ID；不得编造热点。',
  '【输出格式】',
  '只输出 JSON，不要 Markdown。格式：{"items":[{"title":"...","angle":"...","reason":"...","score":80,"hotspots":[{"id":"h1","role":"primary","relevanceScore":90}]}]}',
].join('\n')
```

- [ ] **Step 5: 更新行式推荐入口**

`recommendOpportunities` 同样最多读取 50 条热点，并复用 `buildRecommendationContext` 与相同标题规则；继续输出现有“标题 | 角度 | 推荐理由”格式，避免改变 controller 响应。

- [ ] **Step 6: 运行 AI 测试并确认 GREEN**

Run:

```bash
cd apps/api && npx jest src/modules/ai/ai.service.spec.ts --runInBand
```

Expected: PASS。

- [ ] **Step 7: 提交 AI 提示词改动**

```bash
git add apps/api/src/modules/ai/ai.service.ts apps/api/src/modules/ai/ai.service.spec.ts
git commit -m "feat(ai): 丰富首页内容推荐提示词" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

### Task 5: 回归验证与交付

**Files:**
- Verify: `apps/api/src/modules/dashboard/dashboard.service.spec.ts`
- Verify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Verify: `apps/api/src/**/*.spec.ts`

- [ ] **Step 1: 运行两个模块的定向测试**

```bash
cd apps/api && npx jest src/modules/dashboard/dashboard.service.spec.ts src/modules/ai/ai.service.spec.ts --runInBand
```

Expected: PASS，且无新增 warning 或未处理 Promise。

- [ ] **Step 2: 运行后端全量测试**

```bash
cd apps/api && npx jest --runInBand
```

Expected: PASS。

- [ ] **Step 3: 运行后端构建**

```bash
cd apps/api && npx nest build
```

Expected: exit code 0，无 TypeScript 错误。

- [ ] **Step 4: 检查最终差异和提交范围**

```bash
git diff --check
git status --short
git log -5 --oneline
```

确认不包含用户已有的 `apps/web/public/logo.png`、`crawlers/` 或规划工作文件。

- [ ] **Step 5: 若验证阶段产生必要修正，提交修正**

```bash
git add apps/api/src/modules/ai/ai.service.ts apps/api/src/modules/ai/ai.service.spec.ts apps/api/src/modules/dashboard/dashboard.service.ts apps/api/src/modules/dashboard/dashboard.service.spec.ts
git commit -m "fix(ai): 完善首页推荐上下文验证" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

仅在确有修正时执行本提交；没有额外变更则跳过。
