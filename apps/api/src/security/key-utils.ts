/**
 * API Key 判断工具
 * 种子/测试数据使用含 test 的占位 key（sk-test-* / sk-ant-test-*），
 * 解密后含 test 或过短视为"测试占位 key"——不用于真实调用，也无法做真实连通性测试。
 */
export function isTestPlaceholderKey(decrypted: string): boolean {
  return decrypted.toLowerCase().includes('test') || decrypted.length <= 8
}
