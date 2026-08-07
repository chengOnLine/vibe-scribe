/**
 * 富文本正文工具：兼容历史纯文本正文 → HTML，供富文本编辑器正常换行渲染。
 * 正文统一按 HTML 存取（富文本编辑器输出 HTML）。
 */

/** 判断字符串是否已包含富文本结构标签（视为 HTML） */
export function looksLikeHtml(text: string): boolean {
  return /<(?:p|h[1-6]|div|br|ul|ol|li|strong|em)\b/i.test(text)
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * 纯文本 → HTML 段落：空行分段包 <p>，段内换行转 <br>。
 * 已是 HTML 则原样返回（不重复包裹）。
 */
export function plainTextToHtml(text: string | null | undefined): string {
  const t = (text ?? '').trim()
  if (!t) return ''
  if (looksLikeHtml(t)) return t
  return t
    .split(/\n{2,}/)
    .map((para) => escapeHtml(para.trim()).replace(/\n/g, '<br>'))
    .filter(Boolean)
    .map((p) => `<p>${p}</p>`)
    .join('')
}
