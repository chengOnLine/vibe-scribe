# 首页 AI 内容推荐提示词优化设计

## 背景

首页刷新内容推荐时，系统已经读取完整的当前内容策略和热点记录，但传给 AI 的数据只保留了策略名称、建议角度，以及热点 ID、标题和热度。策略中的行业、描述、受众、业务目标、痛点、语气和关键词规则没有参与生成；热点中的关键词、摘要、正文、来源和原文链接也没有进入提示词。这会削弱推荐与策略的匹配程度，并促使模型直接复用热点标题。

## 目标

1. 向首页内容推荐模型提供完整且有业务意义的当前策略上下文。
2. 向模型提供足够的热点事实信息，并明确包含原文链接。
3. 通过提示词要求模型重新创作推荐标题，不得直接复用或轻微改写热点标题。
4. 保持现有推荐 JSON 响应、解析、持久化和前端展示接口不变。

## 非目标

- 不增加推荐标题与热点标题的程序化相似度校验。
- 不增加 AI 输出后的自动重试、修正或剔除流程。
- 不修改数据库结构、热点采集流程或前端页面。
- 不要求模型访问原文链接；链接作为来源与事实核验上下文提供。模型仍应优先依据提示词中随附的摘要和正文节选生成推荐。

## 方案选择

采用结构化精选上下文，而不是把 Prisma 对象整体序列化给模型，也不是只在现有提示词中追加链接。

该方案显式选择会影响推荐质量的字段，以中文分区呈现，并对热点正文做长度限制。这样既能补全信息，又能控制提示词噪声与 token 消耗。

## 数据流

首页刷新推荐的数据流保持不变：

1. `DashboardService.refreshRecommendations` 读取当前策略并筛选候选热点。
2. Dashboard 将完整推荐上下文映射为 `RecommendOpportunitiesInput`。
3. `AIService.recommendStructuredOpportunities` 构建结构化提示词并调用 `recommend_opportunities` 用途模型。
4. AI 返回现有 JSON 结构，服务继续使用现有解析与热点 ID 校验逻辑。
5. Dashboard 按现有方式保存推荐及其热点关联。

同时更新 `AIService.recommendOpportunitiesForDashboard` 和行式推荐提示词，避免同一 AI 服务中的首页推荐入口继续丢失字段或使用不同的标题规则。

## 输入上下文

### 当前策略

`RecommendOpportunitiesInput.strategy` 支持以下字段：

- `id`
- `name`
- `industry`
- `description`
- `audience`
- `businessGoal`
- `painPoints`
- `angles`
- `tone`
- `includeKeywords`
- `excludeKeywords`
- `relevanceMode`

未设置的可选字段显示为“未设置”，数组字段以顿号连接。字段使用明确的中文标签，避免模型依赖数据库字段名猜测语义。

### 候选热点

`RecommendOpportunitiesInput.hotspots` 支持以下字段：

- `id`
- `title`
- `keyword`
- `keywords`
- `summary`
- `content`
- `sourceText`
- `sourceUrl`
- `heatScore`
- `collectedAt`

每条热点使用独立编号块呈现。正文仅传递清理空白后的节选，单条最多 1200 个字符；超过限制时使用省略号标识。提示词同时提供摘要和正文节选，是因为部分热点可能只具备其中一种信息。原文链接始终以独立字段呈现，没有链接时明确标记“未提供”。

## 提示词规则

提示词由四个部分组成：

1. **角色与任务**：定义模型为内容选题策划助手，根据当前策略和候选热点生成指定数量的创作角度。
2. **当前策略**：列出全部策略字段，要求推荐理由说明匹配的策略要素。
3. **候选热点**：按热点块提供事实、摘要、正文节选、来源和原文链接。
4. **输出约束**：保持现有 JSON schema，且只能引用给定热点 ID。

标题规则明确为：

- `title` 是面向目标读者的全新内容选题标题，不是热点原文标题。
- 不得逐字复用任一热点标题。
- 不得只在热点标题前后添加“解读”“分析”“如何看”等简单前后缀。
- 标题应体现当前策略的受众、内容价值或独特切入点。
- `angle` 描述具体创作切口，与 `title` 分工明确。

本次按用户选择仅使用提示词约束，不在解析阶段比较标题相似度。

## 兼容性与错误处理

- 所有新增字段均为可选字段，已有单元测试和内部调用可以继续传入最小对象。
- 缺失字段以“未设置”或“未提供”表示，不产生 `undefined`、`null` 等实现细节文本。
- 模型路由、超时、操作日志、响应解析和未知热点 ID 校验保持不变。
- 不更改现有失败策略：推荐用途模型缺失或模型调用失败时继续抛出当前错误。

## 测试设计

遵循 TDD，在实现前增加失败测试：

1. Dashboard 测试验证刷新推荐时完整传递策略字段与热点字段，包括 `sourceUrl`。
2. AI service 测试捕获模型请求体，验证提示词包含完整策略标签和值。
3. AI service 测试验证热点摘要、正文节选、来源、原文链接、关键词和采集时间进入提示词。
4. AI service 测试验证标题重新创作规则明确存在，并保留现有 JSON 输出约束。
5. AI service 测试验证超长热点正文被截断，避免请求体无界增长。

完成后运行 AI 与 Dashboard 定向测试、后端全量 Jest 测试和 Nest 构建。

## 影响文件

- `apps/api/src/modules/ai/ai.service.ts`
- `apps/api/src/modules/ai/ai.service.spec.ts`
- `apps/api/src/modules/dashboard/dashboard.service.ts`
- `apps/api/src/modules/dashboard/dashboard.service.spec.ts`

不涉及数据库迁移、共享包构建或前端构建。
