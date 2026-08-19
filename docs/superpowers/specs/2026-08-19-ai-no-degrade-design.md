# 禁止 AI 调用降级设计规格

> 日期：2026-08-19
> 状态：设计稿
> 范围：生成初稿 / 改写 / 素材摘要 / 热点补全 / 创作角度推荐全部 AI 调用禁止 mock 降级，失败直接返回错误码 50010 与具体原因，方便排查

## 背景

当前 `AIService` 对部分 AI 操作在失败或无可用模型时降级为规则 mock，返回 `degraded: true`，创作流程"不中断"但掩盖了真实故障，排查困难：

| 操作 | 现状 | 降级行为 |
| --- | --- | --- |
| 生成初稿 `generateArticle` | 降级 | 全候选失败/无模型 → `mockGenerate` + `degraded: true` |
| 素材摘要 `summarizeMaterial` | 降级 | 失败/无模型 → `mockSummary` |
| 热点补全 `enrichHotspot` | 降级 | 失败/无模型 → fallback（mockSummary/mockKeywords） |
| 文章改写 `rewriteArticle` | 不降级 | 失败抛 `BadRequestException('AI 改写失败：…')` |
| 创作角度推荐 `recommendOpportunities` / `recommendStructuredOpportunities` | 不降级 | 抛 BadRequestException / 原始 Error |

`common/response.ts` 已定义 `AI_CALL_FAILED: 50010` 常量但**未实际使用**；当前 AI 失败主要走 BadRequestException（40001，参数错误语义）或原始 Error，错误码不准确、原因不统一。

## 目标

1. 全部 AI 操作禁止 mock 降级：失败或无可用模型时直接抛错。
2. 报错统一返回 `code=50010`（AI_CALL_FAILED）+ `message=具体原因`，前端与日志可直接展示。
3. 删除 mock 降级相关代码（mockGenerate/mockSummary/mockKeywords/recordDegradedLog）与 `degraded` 返回字段。
4. 前端同步清理 degraded 相关提示逻辑（AiDraftModal、首页推荐标签）。

## 非目标

1. 不改多候选模型逐个尝试的回退链——这是正常路由行为，非降级。
2. 不改操作日志模块、GenerationTrace、maxTokens 绑定（已完成）、模型路由、信源采集器。
3. 不做 AI 失败自动重试/退避（用户未要求，YAGNI；如后续需要单独设计）。

## 错误模型（新增 AiServiceException）

在 `apps/api/src/common/` 下新增错误类与过滤器识别：

```ts
// common/errors/ai-service.exception.ts
export class AiServiceException extends Error {
  /** 业务错误码，默认 AI 调用失败 50010 */
  constructor(
    message: string,
    public readonly errorCode: string = '50010',
  ) {
    super(message)
  }
}
```

`all-exceptions.filter.ts` / `http-exception.filter.ts` 在现有分支基础上增加识别：命中 `AiServiceException` 时 `code = exception.errorCode`（50010）、`message = exception.message`，透出给前端。

（如项目已有统一异常基类，则让 `AiServiceException` 继承之并复用其 code 字段；实现时以现有过滤器结构为准。）

## ai.service 改造（删除全部 mock 降级，统一抛错）

| 方法 | 现状 | 改为 |
| --- | --- | --- |
| `generateArticle` | 全候选失败/无模型 → `mockGenerate` + `degraded: true` | 无候选 → `throw new AiServiceException('未配置可用的生成初稿模型')`；全部候选调用失败 → `throw new AiServiceException('生成初稿失败：<最后错误 message>')` |
| `rewriteArticle` | 失败抛 `BadRequestException('AI 改写失败：…')` | 改抛 `AiServiceException('文章改写失败：<最后错误 message>')` |
| `summarizeMaterial` | 失败/无模型 → `mockSummary` | 无模型 → `AiServiceException('未配置可用的素材摘要模型')`；调用失败 → `AiServiceException('素材摘要失败：<错误 message>')` |
| `enrichHotspot` | 失败/无模型 → fallback | 无模型 → `AiServiceException('未配置可用的热点补全模型')`；调用失败 → `AiServiceException('热点补全失败：<错误 message>')` |
| `recommendOpportunities` / `recommendStructuredOpportunities` | BadRequestException / 原始 Error | 统一 `AiServiceException('未配置可用的内容推荐模型')` / `AiServiceException('内容推荐失败：<错误 message>')` |

要点：

- **保留**：多候选回退链（`for` 循环逐个尝试，全部失败才抛）；`callModelText` 内 `recordModelCall` 失败日志照常写入（errorCode HTTP_xxx + 响应体，配合日志管理追溯）。
- **删除**：`mockGenerate`、`mockSummary`、`mockKeywords`、`recordDegradedLog` 私有方法及其所有调用点；`GenerateArticleResult.degraded`、`StructuredOpportunityResult.degraded` 字段。
- 错误信息质量（排查核心）：真实调用失败透出具体原因（如「生成初稿失败：模型调用失败: 529」）；无可用模型明确「未配置可用的<用途>模型」，区分"配置缺失"与"模型故障"。

## workbench 与前端清理

- `workbench.service.ts` `generateDraft`：删除返回对象中的 `degraded: generated.degraded` 字段；`ai.generateArticle` 抛出的 AiServiceException 由全局过滤器统一处理，controller 无需额外改动。
- 前端：
  - `AiDraftModal.vue`：删除 `response.data.degraded ? '已生成初稿（当前为降级内容）' : 'AI 初稿已生成'` 分支，统一成功提示；catch 分支直接展示后端 message（即 50010 原因）。
  - `HomePage.vue` / `utils/opportunity.ts`：删除 degraded 标签（`opportunitySourceSummary`/`opportunityStatusHint` 中 degraded 分支）与「AI 暂不可用，已按规则生成」提示；推荐失败时前端展示后端错误。

## 测试（TDD，先红后绿）

### ai.service.spec.ts

- 删除/改造降级断言用例：
  - 「全部启用模型失败时降级 mock 并标记 degraded=true」→ 改为断言 `rejects.toThrow`（AiServiceException，message 含「生成初稿失败」与「模型调用失败」）。
  - 「无可用模型时直接走 mock」→ 改为断言 `rejects.toThrow('未配置可用的生成初稿模型')`。
  - 「测试 key 走 mock 摘要」「素材摘要无可用模型时记录 partial_success」「热点补全无可用模型时记录 partial_success」等 → 改为断言抛错（message 含「未配置可用的…模型」）。
  - 「生成初稿全部模型失败降级 mock 时记录 partial_success 日志」→ 改为断言抛错，且 `operationLogs.record` 仍收到 failed 记录（模型调用失败日志保留）。
- 新增：真实调用失败透出原因（如 fetch reject 后 `rejects.toThrow('生成初稿失败')` 且 message 含错误详情）。
- 既有成功路径用例（degraded=false 断言）→ 删除 `degraded` 断言，其余保留。

### all-exceptions.filter.spec.ts

- 新增：`AiServiceException('生成初稿失败：模型调用失败: 529')` → 断言响应 `code === 50010`、`message` 透出。

### 前端

- `AiDraftModal.spec.ts`：删除 `degraded: false` mock 字段与降级分支断言；成功提示断言更新为「AI 初稿已生成」。
- `utils/opportunity.spec.ts`：删除 degraded 相关用例或改为纯 warnings 分支。

### workbench.service.spec.ts

- 适配 `generateDraft` 返回字段删除（不再含 degraded）；错误传播用例更新为 AiServiceException。

## 验证

```bash
cd apps/api && npx jest                 # 全量（先 cd apps/api 避免 babel 配置错）
cd apps/api && npx nest build           # 后端类型检查
npm run build --workspace @vibe-scribe/web   # 前端 vue-tsc + 构建
```

实测（可选）：停用全部模型后调用工作台生成初稿，期望响应 `code=50010, message=未配置可用的生成初稿模型`；配置真实模型且代理 529 时，期望 `code=50010, message=生成初稿失败：模型调用失败: 529`。

## 定义完成

- 新增/改造用例覆盖：5 类 AI 操作失败抛 50010、无可用模型抛 50010、过滤器透出、前端清理。
- `npx jest` + `nest build` + `vue-tsc` 通过。
- 已提交，提交信息符合规范。
