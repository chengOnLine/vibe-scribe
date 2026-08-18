# DeepSeek V4 Flash Disable Thinking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 仅为 `deepseek-v4-flash` 模型按所选 API 协议显式关闭思考模式。

**Architecture:** 在现有 `AIService.callModelText` 请求构造处规范化模型 ID，并按 Anthropic/OpenAI 协议分别附加官方关闭参数。保持配置模型、响应解析和其他模型请求不变。

**Tech Stack:** NestJS、TypeScript、Jest、原生 Fetch API

---

### Task 1: 精确控制关闭思考参数

**Files:**
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Modify: `apps/api/src/modules/ai/ai.service.ts`

- [ ] **Step 1: 写 Anthropic 精确匹配测试**

修改现有 Anthropic 用例，使 ` DeepSeek-V4-Flash ` 得到：

```ts
expect(body.thinking).toEqual({ type: 'disabled' })
expect(body.reasoning).toBeUndefined()
```

并新增 `deepseek-v4-pro` 用例，断言：

```ts
expect(body.reasoning).toBeUndefined()
```

- [ ] **Step 2: 写 OpenAI 协议测试**

配置 `protocol: 'openai'` 和 `modelId: 'deepseek-v4-flash'`，断言请求体：

```ts
expect(body.thinking).toEqual({ type: 'disabled' })
```

- [ ] **Step 3: 运行测试确认失败**

Run: `cd apps/api; npx jest src/modules/ai/ai.service.spec.ts --runInBand`

Expected: Anthropic 请求仍错误携带 `reasoning` 且缺少 `thinking`；`deepseek-v4-pro` 仍错误携带 `reasoning`；OpenAI 请求缺少 `thinking`。

- [ ] **Step 4: 实现最小请求构造逻辑**

在 `callModelText` 内规范化并精确匹配模型 ID：

```ts
const isDeepSeekV4Flash =
  model.modelId.trim().toLowerCase() === 'deepseek-v4-flash'
```

Anthropic 和 OpenAI-compatible payload 对匹配模型附加：

```ts
thinking: { type: 'disabled' }
```

- [ ] **Step 5: 运行目标测试确认通过**

Run: `cd apps/api; npx jest src/modules/ai/ai.service.spec.ts --runInBand`

Expected: PASS。

### Task 2: 回归与交付

**Files:**
- Verify: `apps/api/src/modules/ai/ai.service.ts`
- Verify: `apps/api/src/modules/ai/ai.service.spec.ts`

- [ ] **Step 1: 运行后端全量测试**

Run: `cd apps/api; npx jest --runInBand`

Expected: 所有测试通过。

- [ ] **Step 2: 运行后端构建**

Run: `cd apps/api; npx nest build`

Expected: exit code 0。

- [ ] **Step 3: 检查差异**

Run: `git diff --check`

Expected: 无空白错误，仅包含本需求文件。

- [ ] **Step 4: 提交实现**

```bash
git add apps/api/src/modules/ai/ai.service.ts apps/api/src/modules/ai/ai.service.spec.ts
git commit -m "fix(ai): 关闭 DeepSeek V4 Flash 思考模式" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```
