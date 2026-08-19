/**
 * 操作日志脱敏工具
 *
 * 用于在写入 operation_logs 前对 detail / diff / metadata 等 JSON 字段做脱敏：
 * - 敏感 key（apiKey/authorization/cookie/password/token/secret 等）替换为 [REDACTED]
 * - body/content/prompt/response 超过 500 字符时截断
 * - requestContent/payloadText/bodyText（AI 模型调用请求/响应）保留全文，便于完整排查
 * - 数组超过 20 项时截断并标记
 * - 深度达到 4 后停止递归，值原样返回
 */

const SENSITIVE_KEYS = new Set([
  'apikey',
  'apikeyencrypted',
  'authorization',
  'cookie',
  'password',
  'token',
  'secret',
])

const BIG_STRING_KEYS = new Set([
  'body',
  'content',
  'prompt',
  'response',
])
// 注意：requestContent / payloadText / bodyText（AI 模型调用请求/响应）刻意不在
// BIG_STRING_KEYS 中——保留全文入库，便于完整排查，仅 headers 等敏感字段被脱敏。

const MAX_ARRAY_ITEMS = 20
const MAX_STRING_LENGTH = 500
const MAX_DEPTH = 4
const REDACTED = '[REDACTED]'
const TRUNCATION_SUFFIX = '…'

/**
 * 递归脱敏一个任意 JSON 值。
 * depth 0 = 顶层；深度达到 MAX_DEPTH 的值原样返回，不再继续处理。
 */
export function sanitizeOperationLogValue(
  value: unknown,
  depth = 0,
): unknown {
  if (value === null || value === undefined) return value
  if (typeof value === 'string') return value
  if (typeof value !== 'object') return value

  if (depth >= MAX_DEPTH) return value

  if (Array.isArray(value)) {
    const items = value
      .slice(0, MAX_ARRAY_ITEMS)
      .map((item) => sanitizeOperationLogValue(item, depth + 1))
    if (value.length > MAX_ARRAY_ITEMS) {
      return { items, truncated: true }
    }
    return items
  }

  const source = value as Record<string, unknown>
  const result: Record<string, unknown> = {}
  for (const [key, child] of Object.entries(source)) {
    const lowerKey = key.toLowerCase()
    if (SENSITIVE_KEYS.has(lowerKey)) {
      result[key] = REDACTED
    } else if (
      BIG_STRING_KEYS.has(lowerKey) &&
      typeof child === 'string' &&
      child.length > MAX_STRING_LENGTH
    ) {
      result[key] = child.slice(0, MAX_STRING_LENGTH) + TRUNCATION_SUFFIX
    } else {
      result[key] = sanitizeOperationLogValue(child, depth + 1)
    }
  }
  return result
}
