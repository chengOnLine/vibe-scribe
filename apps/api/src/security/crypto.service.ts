import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'crypto'
import { maskSecret } from './mask-secret'

/**
 * API Key 加密服务：AES-256-GCM 对称加密。
 * 密文格式：ivBase64.tagBase64.dataBase64（'.' 分隔）
 * 前端只提交明文，服务端加密存储；列表/详情只返回 maskSecret 脱敏结果。
 */
@Injectable()
export class CryptoService {
  private readonly key: Buffer

  constructor(config: ConfigService) {
    const raw = config.get<string>(
      'ENCRYPTION_KEY',
      'vibe-scribe-dev-encryption-key-change-me',
    )
    this.key = createHash('sha256').update(raw).digest()
  }

  encrypt(plain: string): string {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.key, iv)
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return [
      iv.toString('base64'),
      tag.toString('base64'),
      encrypted.toString('base64'),
    ].join('.')
  }

  decrypt(payload: string): string {
    const parts = payload.split('.')
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted payload')
    }
    const [ivB64, tagB64, dataB64] = parts
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(ivB64, 'base64'),
    )
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'))
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ])
    return decrypted.toString('utf8')
  }

  /** 返回脱敏展示字符串（不返回明文） */
  mask(secret: string): string {
    return maskSecret(secret)
  }
}
