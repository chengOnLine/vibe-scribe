import {
  OPERATION_ACTOR_TYPE_LABELS,
  OPERATION_RESULT_LABELS,
  type OperationActorType,
  type OperationLogFacets,
  type OperationResult,
} from '@vibe-scribe/shared'

/** 操作结果中文标签，未知结果回退为原始值 */
export function operationResultLabel(result: OperationResult): string {
  return OPERATION_RESULT_LABELS[result] ?? result
}

/** 操作结果对应的 Naive UI NTag 类型 */
export function operationResultTagType(
  result: OperationResult,
): 'success' | 'error' | 'warning' {
  if (result === 'success') return 'success'
  if (result === 'failed') return 'error'
  return 'warning' // partial_success
}

/** 操作主体类型中文标签，未知类型回退为原始值 */
export function operationActorLabel(actor: OperationActorType): string {
  return OPERATION_ACTOR_TYPE_LABELS[actor] ?? actor
}

/** 操作主体类型对应的 Naive UI NTag 类型 */
export function operationActorTagType(
  actor: OperationActorType,
): 'default' | 'info' | 'success' | 'warning' | 'primary' {
  if (actor === 'user') return 'info'
  if (actor === 'system') return 'default'
  if (actor === 'ai') return 'warning'
  return 'primary' // scheduled_task
}

/** 模块中文标签：优先从 facets 查询，未命中回退为原始值 */
export function operationModuleLabel(
  module: string,
  facets?: OperationLogFacets,
): string {
  const found = facets?.modules.find((m) => m.value === module)
  return found?.label ?? module
}

/** 操作动作中文标签：优先从 facets 查询，未命中回退为原始值 */
export function operationActionLabel(
  action: string,
  facets?: OperationLogFacets,
): string {
  const found = facets?.actions.find((a) => a.value === action)
  return found?.label ?? action
}

/**
 * 安全 JSON 序列化：
 * - 正常对象输出美化后的 JSON
 * - 循环引用时用 WeakSet 记录已访问对象，输出 [Circular] 代替递归
 * - 仍失败时回退为 String(value)
 */
export function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? String(value)
  } catch {
    const seen = new WeakSet<object>()
    try {
      return (
        JSON.stringify(
          value,
          (_key, val) => {
            if (typeof val === 'object' && val !== null) {
              if (seen.has(val)) return '[Circular]'
              seen.add(val)
            }
            return val
          },
          2,
        ) ?? String(value)
      )
    } catch {
      return String(value)
    }
  }
}
