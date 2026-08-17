# AI 起稿风格与模型选择设计

## 背景

当前首页推荐和热点雷达可以把内容带入工作台，但两个入口的动作分别是“去创作”和“引用到工作台”，且不会在起稿前让用户明确选择写作风格与大模型。内容策略近期还包含平台写作风格绑定，这与“内容策略决定写什么、写作风格决定怎么写”的产品原则不一致。

本设计将两个入口统一为“AI 起稿”：用户先选择当前启用的写作风格和可用大模型，再由后端根据选定的推荐/热点/素材直接生成文章初稿并打开工作台。

## 目标与非目标

### 目标

- 移除内容策略与写作风格之间的绑定。
- 首页和热点雷达使用统一的“AI 起稿”入口。
- 起稿前强制选择启用中的写作风格和支持初稿生成的启用模型。
- 根据选定素材的标题、摘要、正文片段和来源生成文章，而不是只传素材标题。
- 生成后保存文章正文、选定风格、素材引用、AI 调用记录和文章版本。
- 复用同一套后端编排流程，便于未来从素材页接入。

### 非目标

- 不重新设计文章工作台的编辑器。
- 不改变文章状态机、API Key 加密规则或模型用途枚举。
- 不删除文章已有的 `styleId`，也不删除已有平台稿件的独立风格字段。
- 不在本次工作中实现新的发布、导出或多平台发布流程。

## 方案选择

评估过三种方案：

1. 分别扩展首页和热点雷达现有接口，在两个 service 中实现起稿编排。改动较小，但两条业务流程容易分叉。
2. 前端先创建文章，再调用现有工作台生成接口。实现较快，但配置校验、失败处理和素材准备会分散在两个页面，并可能留下空文章。
3. 新增统一的 AI 起稿编排接口，由前端只提供来源和配置，由后端统一完成校验、素材准备、文章创建、生成和持久化。

采用第 3 种方案。统一接口放在工作台模块，因为它最终创建并返回工作台文章，同时复用现有 `AIService.generateArticle`、文章版本和生成轨迹逻辑。

## 后端设计

### 统一接口

新增：

```text
POST /api/workbench/articles/ai-draft
```

请求示例：

```json
{
  "recommendationId": "可选：首页推荐 ID",
  "hotspotIds": ["可选：热点 ID"],
  "materialIds": ["可选：已有素材 ID"],
  "styleId": "必填：启用中的风格 ID",
  "modelId": "必填：启用且支持初稿生成的模型 ID",
  "instruction": "可选：补充要求"
}
```

`recommendationId`、`hotspotIds`、`materialIds` 至少提供一种来源；多个来源可以组合，服务端去重素材和热点。

返回示例：

```json
{
  "articleId": "article-id",
  "materialIds": ["material-id-1", "material-id-2"],
  "generationTraceId": "trace-id",
  "degraded": false
}
```

### 编排流程

1. 校验 `styleId` 对应的 `StyleProfile.status` 为 `active`。
2. 校验 `modelId` 对应的 `ModelConfig.status` 为 `active`，并且 `purposes` 包含 `generate_draft` 或 `general`。
3. 解析来源：
   - 推荐来源加载机会、关联热点、推荐标题、角度、理由和当前策略。
   - 热点来源将热点按 `hotspotId` 转换或复用为文章素材。
   - 素材来源直接加载已有素材。
4. 创建或复用文章素材，并创建 `ArticleMaterial` 引用。
5. 创建文章：推荐来源使用 `strategy_hotspot`，热点来源使用 `radar_selected`；保存推荐得到的策略、标题、话题和角度；保存用户选择的 `styleId`。
6. 拼接素材上下文：每项包含标题、摘要或正文片段、来源链接，限制总长度避免超出模型上下文。
7. 使用当前策略内容规则作为 `strategyPrompt`，使用所选风格提示词作为 `stylePrompt`，明确保持二者独立。
8. 调用 `AIService.generateArticle`，传递用户明确选择的 `modelId`。
9. 成功后保存生成的标题、正文、摘要和标签，文章从 `idea`/`ready_to_draft` 进入 `draft`，写入 `GenerationTrace` 与 `ArticleVersion(source=ai_generate)`。
10. 返回文章和生成轨迹 ID，前端打开工作台。

生成失败时保留已经准备好的素材及引用，不写入半成品正文，并返回 AI 错误；已有正文不得被覆盖。沿用现有无真实可用模型时的 mock 降级行为，并通过 `degraded=true` 提醒工作台人工审核。

### 内容策略解除绑定

- 从 `CreateStrategyDto`、`UpdateStrategyDto`、共享 `ContentStrategy` 类型和策略页面移除 `platformStyles`。
- 删除 `PlatformStyleDto`、`ContentStrategiesService.replacePlatformStyles` 和策略查询中的 `platformStyles` include/map 逻辑。
- 从 Prisma `ContentStrategy`/`StyleProfile` 移除 `StrategyPlatformStyle` 关系，并删除 `StrategyPlatformStyle` 模型；新增 migration 删除 `strategy_platform_styles` 表。
- 推荐逻辑继续读取策略的行业、受众、痛点、角度等内容规则。
- `Article.styleId`、`StyleProfile.applicablePlatforms`、`ArticleVariant.styleId` 保留；它们不再通过内容策略绑定。
- 推荐或文章创建流程不再从策略生成平台风格快照。

## 前端设计

### 统一弹窗

新增可复用 `AiDraftModal`，由首页和热点雷达提供来源信息并处理成功后的跳转。

弹窗打开时加载：

```text
GET /api/styles?page=1&pageSize=100&status=active
GET /api/models?page=1&pageSize=100&status=active
```

风格下拉展示所有启用风格。模型下拉仅展示 `purposes` 包含 `generate_draft` 或 `general` 的启用模型。两项均为必选，不自动替用户选中；未选齐时确认按钮禁用。

首页提示推荐关联的热点数量；热点雷达提示当前选中的热点数量。确认时显示 loading，调用统一接口。成功后关闭弹窗、清除热点选择并打开 `/workbench/:articleId`；失败时保留弹窗和选择状态。

没有可用风格或模型时显示配置提示，并提供跳转风格管理/模型管理的入口。

### 入口改名

- 首页推荐卡片按钮：`去创作` 改为 `AI 起稿`。
- 热点雷达顶部按钮：`引用到工作台` 改为 `AI 起稿`。

父页面不再分别执行转素材、创建文章和生成初稿。

## 错误处理

| 场景 | 响应 |
| --- | --- |
| 风格不存在或未启用 | `40002`，字段 `styleId` |
| 模型不存在、未启用或用途不匹配 | `40002`，字段 `modelId` |
| 未提供任何素材来源 | `40002` |
| 推荐、热点或素材不存在 | `40400` |
| AI 调用失败 | `50010`，不覆盖正文 |
| AI 使用降级 mock | 成功响应，`degraded=true` |

## 测试设计

### 后端

- 统一起稿 service：配置状态与用途校验。
- 推荐、热点、已有素材三种来源解析。
- 热点转换素材去重与文章引用创建。
- 策略提示词与风格提示词同时传递且彼此独立。
- 明确传递用户选择的模型 ID。
- 生成成功后文章状态、字段、版本和生成轨迹正确。
- 生成失败不覆盖正文，错误结构正确。
- 策略创建/编辑不再接收平台风格绑定。

### 前端

- 模型用途筛选只保留 `generate_draft/general`。
- 弹窗必须同时选择风格和模型才能提交。
- 首页与热点雷达按钮文字及请求来源正确。
- 起稿失败时弹窗和用户选择保持不变。
- 策略页面不再展示或提交平台风格绑定。

### 构建与回归

```powershell
npm run build --workspace @vibe-scribe/shared
Set-Location apps/api
npx jest
npx nest build
Set-Location ../..
npm test --workspace @vibe-scribe/web
npm run build --workspace @vibe-scribe/web
npm run test:e2e
```

## 验收标准

- 内容策略新建/编辑不再出现写作风格绑定。
- 首页和热点雷达都显示“AI 起稿”。
- 点击后必须选择启用风格和可用模型。
- 确认后根据对应素材生成文章草稿并打开工作台。
- 文章保存所选风格，生成轨迹记录所选模型，策略只作为内容上下文。
- 配置无效时不会生成错误配置的文章，也不会丢失已选素材。
