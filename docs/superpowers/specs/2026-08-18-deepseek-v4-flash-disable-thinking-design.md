# DeepSeek V4 Flash 关闭思考模式设计

## 目标

当模型配置的 `modelId` 为 `deepseek-v4-flash` 时，显式关闭 DeepSeek 思考模式，避免思考内容占用输出 token 或导致业务调用拿不到最终正文。模型 ID 匹配忽略大小写及首尾空格。

## 请求规则

- Anthropic 协议：请求体增加 `thinking: { type: "disabled" }`。
- OpenAI 协议：请求体增加 `thinking: { type: "disabled" }`。
- 其他模型：不增加上述字段，维持原有请求格式。

`reasoning: { effort: "none" }` 不是 DeepSeek Anthropic 格式的思考模式开关；Anthropic 格式的思考强度由 `output_config.effort` 控制，但关闭思考时不发送该字段。

该规则集中在 `AIService.callModelText` 的请求构造逻辑中，覆盖推荐、生成、改写、摘要和质量检查等所有通过该方法发起的模型调用。

## 边界与兼容性

- 不根据供应商 URL 判断模型，避免代理网关或自定义地址影响行为。
- 不对 `deepseek-v4-pro`、旧版 DeepSeek 模型或名称中仅包含 `deepseek` 的其他模型自动关闭思考。
- 不改变模型配置结构、数据库或前端表单。
- 不改变超时、token 上限和响应解析逻辑。

## 测试与验证

在 `ai.service.spec.ts` 覆盖：

1. Anthropic 协议的 `deepseek-v4-flash` 携带 `thinking.type=disabled`，且不携带 `reasoning`。
2. OpenAI 协议的 `deepseek-v4-flash` 携带 `thinking.type=disabled`。
3. 模型 ID 大小写和首尾空格不影响匹配。
4. 其他 DeepSeek 模型与非 DeepSeek 模型均不携带关闭思考参数。

完成后运行 AI 模块测试、后端全量测试与 Nest 构建。
