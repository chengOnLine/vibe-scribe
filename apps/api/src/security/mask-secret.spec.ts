import { maskSecret } from './mask-secret'

describe('maskSecret 脱敏逻辑', () => {
  it('空串返回空串', () => {
    expect(maskSecret('')).toBe('')
    expect(maskSecret(undefined as unknown as string)).toBe('')
  })

  it('长度 <= 8 全部打码', () => {
    expect(maskSecret('12345678')).toBe('••••••••')
  })

  it('保留前 3 后 4，中间打码', () => {
    const result = maskSecret('sk-abc1234567890xyz')
    expect(result.startsWith('sk-')).toBe(true)
    expect(result.endsWith('xyz')).toBe(true)
    expect(result.includes('•')).toBe(true)
    // 不泄露中间明文
    expect(result).not.toContain('abc1234567890')
  })

  it('长 key 的中间点号数量封顶 12', () => {
    const longKey = 'a'.repeat(100)
    const result = maskSecret(longKey)
    const dots = result.split('•').length - 1
    expect(dots).toBe(12)
  })
})
