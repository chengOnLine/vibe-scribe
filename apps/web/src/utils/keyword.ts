/**
 * 关键词 chip 解析工具：
 * - 按 Enter / 中英文逗号切分
 * - 去重、空串丢弃、长度上限
 */
export function splitKeywords(input: string): string[] {
  return input
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** 将新输入合并进已有标签：去重 + 上限 */
export function mergeKeywords(
  existing: string[],
  input: string,
  max = 20,
): string[] {
  const next = [...existing]
  for (const part of splitKeywords(input)) {
    if (!next.includes(part) && next.length < max) next.push(part)
  }
  return next
}
