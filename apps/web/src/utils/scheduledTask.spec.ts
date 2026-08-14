import { describe, expect, it } from 'vitest'
import { OperationActorType } from '@vibe-scribe/shared'
import { formatTaskDateTime, requestContextValue } from './scheduledTask'

describe('formatTaskDateTime', () => {
  it('把 UTC ISO 时间转换为浏览器本地时间并精确到秒', () => {
    expect(formatTaskDateTime('2026-08-14T04:00:11.000Z')).toBe(
      '2026-08-14 12:00:11',
    )
  })

  it('空值显示破折号，非法时间保留原值', () => {
    expect(formatTaskDateTime()).toBe('—')
    expect(formatTaskDateTime('invalid')).toBe('invalid')
  })
})

describe('requestContextValue', () => {
  it('非 HTTP 触发缺少请求字段时显示不适用', () => {
    expect(requestContextValue(OperationActorType.ScheduledTask, null)).toBe('不适用')
    expect(requestContextValue(OperationActorType.System, null)).toBe('不适用')
    expect(requestContextValue(OperationActorType.Ai, null)).toBe('不适用')
  })

  it('用户日志缺失显示破折号，真实值原样显示', () => {
    expect(requestContextValue(OperationActorType.User, null)).toBe('—')
    expect(requestContextValue(OperationActorType.User, 'POST')).toBe('POST')
  })
})
