# maxTokens 绑定模型配置设计规格

> 日期：2026-08-19
> 状态：设计稿
> 范围：模型管理（ModelConfig）新增可配置 maxTokens 字段，AI 全部调用点（生成初稿 / 改写 / 摘要 / 热点补全 / 创作角度推荐）改用模型绑定的 maxTokens，未配置回退保守默认 4000

## 背景

当前 `AIService.callModelText` 的 maxTokens 来源混乱：

- 函数默认参数 `maxTokens = 200000`（工作区未提交改动，原为 2000）。
- 各调用点硬编码：生成初稿 200000、改写 384000、推荐 384000、热点补全 4000、摘要 300。
- 工作区存在多处未提交的调大改动（4000→384000 等），已实际引发网关 HTTP 400 超限（`[1210][max_tokens参数非法：限制数值范围[1,131072]]`）。

问题本质：maxTokens 是"模型能力"属性，却散落在各调用点硬编码，无法按模型单独配置，也难以约束不超限。

## 目标

1. `ModelConfig` 新增可空 `maxTokens` 字段，模型管理页可创建/编辑。
2. AI 全部调用点改用模型绑定的 maxTokens：`模型值 ?? 4000`，删除所有硬编码（含 200000/384000 等未提交改动）。
3. 后端 DTO 校验范围 1~131072，前端输入友好（留空 = 默认 4000）。
4. TDD：新增/修改用例覆盖绑定生效与回退逻辑。

## 非目标

1. 不做按用途区分的 maxTokens 映射（如 `{ generate_draft: 4000, rewrite: 8000 }`）——需求是"绑定模型"，YAGNI。
2. 不改模型路由（pickModels）、操作日志（已上线）、GenerationTrace、测试连接逻辑。
3. 不做迁移回填：maxTokens 可空，既有 3 条模型记录保持 null（走默认 4000）。

## 数据模型

`apps/api/prisma/schema.prisma` 的 `ModelConfig` 增加：

```prisma
maxTokens Int? @map("max_tokens")
```

- 可空：未配置走保守默认 4000；兼容既有记录，无需数据回填。
- 迁移：`npx prisma migrate dev --name add_model_max_tokens`（API dev server 运行中需先停服，避免 Windows DLL 锁）。

## 共享类型与 DTO

### packages/shared/src/types/config.ts

`ModelConfig` 接口增加：

```ts
/** 单次请求最大输出 token 数；未配置时后端回退 4000 */
maxTokens?: number | null
```

### create-model.dto.ts / update-model.dto.ts

增加可选字段（两个 DTO 均加）：

```ts
@IsOptional()
@IsInt()
@Min(1)
@Max(131072)
maxTokens?: number
```

需在 imports 增加 `IsInt, Min, Max`。

## models 模块

`apps/api/src/modules/models/models.service.ts`：

- `create()`：`data` 增加 `maxTokens: dto.maxTokens ?? null`。
- `update()`：已有 `const { apiKey, ...rest } = dto` + `data = { ...rest, ... }` 展开，maxTokens 自动透传，无需额外代码。
- 操作日志：create/update 的 `detail` 增加 `maxTokens: record.maxTokens ?? updated.maxTokens`（create 用 record、update 用 updated）。

## ai.service 调用点改造（核心）

`apps/api/src/modules/ai/ai.service.ts`：

### callModelText 签名

- 第 3 参改为可选：`maxTokens?: number`（删除 `= 200000` 默认值）。
- 函数体开头统一解析：

```ts
const resolvedMaxTokens = maxTokens ?? model.maxTokens ?? 4000
```

- 请求体构造处 `max_tokens: maxTokens` 改为 `max_tokens: resolvedMaxTokens`；`recordModelCall` 的 `maxTokens` 字段改为传 `resolvedMaxTokens`（日志记录实际值）。

### 5 个调用点删除硬编码，改传 undefined

| 调用点 | 现状（工作区） | 改为 |
| --- | --- | --- |
| 生成初稿 `callModel` | `callModelText(model, prompt, 200000, { action: 'generate_draft' })` | `callModelText(model, prompt, undefined, { action: 'generate_draft' })` |
| 改写 `rewriteArticle` | `callModelText(candidate, prompt, 384000, { action: 'rewrite' })` | `callModelText(candidate, prompt, undefined, { action: 'rewrite' })` |
| 摘要 `summarizeMaterial` | `callModelText(model, prompt, 300, { action: 'summarize', ... })` | `callModelText(model, prompt, undefined, { action: 'summarize', ... })` |
| 热点补全 `enrichHotspot` | `callModelText(model, prompt, 4000, { action: 'enrich_hotspot', ... })` | `callModelText(model, prompt, undefined, { action: 'enrich_hotspot', ... })` |
| 推荐 `recommendStructuredOpportunities`（2 处） | `callModelText(model, prompt, 384000, { action: 'recommend_opportunities', ... })` 与 `callModelText(model, prompt, 384000)` | 均改传 `undefined` |

（`callModelText` 传入的 model 来自 prisma `modelConfig.findMany/findUnique`，天然含 `maxTokens` 字段；类型签名需把 `maxTokens?: number | null` 加入 model 参数类型。）

## 前端模型管理页

`apps/web/src/pages/ModelPage.vue`：

- `ModelForm` 增加 `maxTokens: number | null`；`form` 初始值 `maxTokens: null`。
- `openCreate()` 重置为 null；`openEdit(item)` 回填 `item.maxTokens ?? null`。
- 表单在「用途」之后增加：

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

- 卡片元信息增加：`<span>Max Tokens：{{ item.maxTokens ?? '默认 4000' }}</span>`。
- imports 增加 `NInputNumber`。

## 测试（TDD，先红后绿）

### models.service.spec.ts（新增）

1. `create` 传 `maxTokens: 8192`：断言 `prisma.modelConfig.create` 收到 `maxTokens: 8192`，返回含 `maxTokens`。
2. `create` 不传：断言 `maxTokens: null`。
3. `update` 传 `maxTokens: 4096`：断言 update data 含 `maxTokens: 4096`。

### ai.service.spec.ts（新增/修改）

1. 新增：模型 `maxTokens: 8192` 时 `generateArticle` 成功，断言 fetch body 的 `max_tokens === 8192`。
2. 新增：模型未配置 maxTokens 时 `generateArticle` 成功，断言 fetch body 的 `max_tokens === 4000`（回退默认）。
3. 新增：改写模型 `maxTokens: 8192` 时 fetch body `max_tokens === 8192`。
4. 修改既有用例：凡断言 fetch body `max_tokens` 的用例按新回退值更新；既有改写/摘要/推荐成功用例因不再传硬编码值，改用模型配置或回退 4000，断言随之调整。

## 验证

```bash
# 迁移
npm run prisma:migrate --workspace @vibe-scribe/api -- --name add_model_max_tokens

# 测试（务必先 cd apps/api）
cd apps/api && npx jest models.service ai.service

# 类型检查
cd apps/api && npx nest build
npm run build --workspace @vibe-scribe/shared   # shared 改动后重建
npm run build --workspace @vibe-scribe/web      # 前端 vue-tsc
```

## 定义完成

- 新增用例覆盖：模型绑定生效（初稿/改写）、未配置回退 4000、models create/update 透传。
- 全量 `npx jest` + `nest build` + `vue-tsc` 通过。
- 迁移已生成并应用。
- 已提交，提交信息符合规范。
