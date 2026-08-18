import { sanitizeOperationLogValue } from './operation-log-sanitizer'

describe('sanitizeOperationLogValue', () => {
  it('敏感 key apiKey 替换为 [REDACTED]', () => {
    const result = sanitizeOperationLogValue({ apiKey: 'sk-test-123' })
    expect(result).toEqual({ apiKey: '[REDACTED]' })
  })

  it('嵌套 authorization 替换为 [REDACTED]', () => {
    const result = sanitizeOperationLogValue({
      headers: { authorization: 'Bearer sk-abc', accept: 'application/json' },
    })
    expect(result).toEqual({
      headers: { authorization: '[REDACTED]', accept: 'application/json' },
    })
  })

  it('敏感 key 大小写不敏感', () => {
    const result = sanitizeOperationLogValue({
      APIKey: 'a',
      Authorization: 'b',
      Token: 'c',
      SECRET: 'd',
    })
    expect(result).toEqual({
      APIKey: '[REDACTED]',
      Authorization: '[REDACTED]',
      Token: '[REDACTED]',
      SECRET: '[REDACTED]',
    })
  })

  it('body 超过 500 字符时截断并追加省略号', () => {
    const long = 'x'.repeat(600)
    const result = sanitizeOperationLogValue({ body: long })
    expect(result).toEqual({ body: `${'x'.repeat(500)}…` })
  })

  it('body 恰好 500 字符不截断', () => {
    const result = sanitizeOperationLogValue({ body: 'x'.repeat(500) })
    expect(result).toEqual({ body: 'x'.repeat(500) })
  })

  it('prompt/response/content 同样截断，非大字段 key 不截断', () => {
    const long = 'x'.repeat(600)
    const result = sanitizeOperationLogValue({
      prompt: long,
      response: long,
      content: long,
      summary: long,
    })
    expect(result).toEqual({
      prompt: `${'x'.repeat(500)}…`,
      response: `${'x'.repeat(500)}…`,
      content: `${'x'.repeat(500)}…`,
      summary: long,
    })
  })

  it('requestContent/payloadText/bodyText 超过 500 字符时截断并追加省略号', () => {
    const long = 'x'.repeat(600)
    const result = sanitizeOperationLogValue({
      requestContent: long,
      payloadText: long,
      bodyText: long,
    })
    expect(result).toEqual({
      requestContent: `${'x'.repeat(500)}…`,
      payloadText: `${'x'.repeat(500)}…`,
      bodyText: `${'x'.repeat(500)}…`,
    })
  })

  it('大字段 key 值为非字符串时正常递归，不截断', () => {
    const result = sanitizeOperationLogValue({
      body: { nested: { apiKey: 'sk-1' } },
    })
    expect(result).toEqual({
      body: { nested: { apiKey: '[REDACTED]' } },
    })
  })

  it('超过 20 项的数组返回 { items, truncated: true }', () => {
    const arr = Array.from({ length: 25 }, (_, i) => i)
    const result = sanitizeOperationLogValue(arr) as {
      items: unknown[]
      truncated: boolean
    }
    expect(result.truncated).toBe(true)
    expect(result.items).toHaveLength(20)
    expect(result.items[0]).toBe(0)
    expect(result.items[19]).toBe(19)
  })

  it('数组截断时元素仍被递归清洗', () => {
    const arr = Array.from({ length: 25 }, () => ({ apiKey: 'sk-1' }))
    const result = sanitizeOperationLogValue(arr) as {
      items: { apiKey: string }[]
      truncated: boolean
    }
    expect(result.truncated).toBe(true)
    expect(result.items[0]).toEqual({ apiKey: '[REDACTED]' })
  })

  it('不超过 20 项的数组原样递归返回', () => {
    const result = sanitizeOperationLogValue([
      { apiKey: 'sk-1' },
      'plain',
      3,
    ])
    expect(result).toEqual([{ apiKey: '[REDACTED]' }, 'plain', 3])
  })

  it('深度达到 4 后停止递归，值原样返回', () => {
    const result = sanitizeOperationLogValue({
      a: { b: { c: { d: { secret: 'sk-hidden' } } } },
    }) as {
      a: { b: { c: { d: unknown } } }
    }
    expect(result.a.b.c.d).toEqual({ secret: 'sk-hidden' })
  })

  it('原始值（数字/布尔/字符串）原样返回', () => {
    expect(sanitizeOperationLogValue(42)).toBe(42)
    expect(sanitizeOperationLogValue(true)).toBe(true)
    expect(sanitizeOperationLogValue('hello')).toBe('hello')
  })

  it('null/undefined 原样返回', () => {
    expect(sanitizeOperationLogValue(null)).toBeNull()
    expect(sanitizeOperationLogValue(undefined)).toBeUndefined()
  })
})
