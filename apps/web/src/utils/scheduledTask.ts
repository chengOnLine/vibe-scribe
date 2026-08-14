import { OperationActorType } from '@vibe-scribe/shared'
import type { OperationActorType as OperationActorTypeValue } from '@vibe-scribe/shared'

const pad = (value: number) => String(value).padStart(2, '0')

/** ISO 时间按浏览器本地时区展示，避免直接截取 UTC 字符串。 */
export function formatTaskDateTime(iso?: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  )
}

/** 非 HTTP 主体没有请求上下文是“不适用”，用户请求缺失才是未知值。 */
export function requestContextValue(
  actorType: OperationActorTypeValue,
  value?: string | null,
): string {
  if (value) return value
  return actorType === OperationActorType.User ? '—' : '不适用'
}
