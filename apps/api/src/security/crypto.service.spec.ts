import { ConfigService } from '@nestjs/config'
import { CryptoService } from './crypto.service'

function createService(): CryptoService {
  const config = { get: () => 'test-encryption-key' } as unknown as ConfigService
  return new CryptoService(config)
}

describe('CryptoService API Key 加密', () => {
  const service = createService()

  it('encrypt/decrypt 往返一致', () => {
    const plain = 'sk-test-1234567890abcdef'
    const encrypted = service.encrypt(plain)
    expect(encrypted).not.toContain(plain)
    expect(service.decrypt(encrypted)).toBe(plain)
  })

  it('同一明文两次加密结果不同（随机 IV）', () => {
    const a = service.encrypt('same-key')
    const b = service.encrypt('same-key')
    expect(a).not.toBe(b)
  })

  it('密文格式为三部分点分', () => {
    const encrypted = service.encrypt('abc')
    expect(encrypted.split('.').length).toBe(3)
  })

  it('mask 返回脱敏且不含明文', () => {
    const plain = 'sk-abcdefghijklmnop'
    const masked = service.mask(plain)
    expect(masked).not.toContain('abcdefghijklmnop')
    expect(masked.startsWith('sk-')).toBe(true)
  })

  it('decrypt 对非法密文抛错', () => {
    expect(() => service.decrypt('not-a-valid-payload')).toThrow()
  })
})
