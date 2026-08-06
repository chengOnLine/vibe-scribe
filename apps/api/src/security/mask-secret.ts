/**
 * API Key 脱敏函数（纯函数，可单测）
 * 规则：
 * - 空串返回 ''
 * - 长度 <= 8 全部打码
 * - 否则保留前 3 位与后 4 位，中间用 • 填充（最多 12 个）
 */
export function maskSecret(secret: string): string {
  if (!secret) return ''
  if (secret.length <= 8) return '••••••••'
  const head = secret.slice(0, 3)
  const tail = secret.slice(-4)
  const dots = Math.min(secret.length - 7, 12)
  return `${head}${'•'.repeat(dots)}${tail}`
}
