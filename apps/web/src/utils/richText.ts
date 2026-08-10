/**
 * 富文本正文工具：兼容历史纯文本正文 → HTML，供富文本编辑器正常换行渲染。
 * 正文统一按 HTML 存取（富文本编辑器输出 HTML）。
 */

/**
 * 取正文中的第一张图片 src（素材卡片封面 / 列表缩略复用）。
 * 兼容单双引号、无引号属性；无图片返回 undefined。
 * 属性值按 HTML 规范可能是转义实体（如 &amp;），解码后再返回，否则 :src 绑定后浏览器无法请求。
 */
export function extractFirstImageUrl(
  text: string | null | undefined,
): string | undefined {
  const t = (text ?? '').trim()
  if (!t) return undefined
  const match = t.match(/<img\b[^>]*?\bsrc\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i)
  if (!match) return undefined
  const src = (match[2] ?? match[3] ?? match[4] ?? '').trim()
  return src ? decodeHtmlEntities(src) : undefined
}

/** 常见 HTML 命名实体（src 属性解码场景足够用） */
const HTML_ENTITY_MAP: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
}

/**
 * 解码 HTML 实体 → 字面字符。支持常见命名实体与十进制/十六进制数字实体；
 * 无法识别的实体原样保留（不抛错）。
 */
export function decodeHtmlEntities(s: string): string {
  if (!s.includes('&')) return s
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-z]+);/gi, (m, e: string) => {
    const lower = e.toLowerCase()
    let code: number
    if (lower.startsWith('#x')) code = parseInt(lower.slice(2), 16)
    else if (lower.startsWith('#')) code = parseInt(lower.slice(1), 10)
    else return HTML_ENTITY_MAP[lower] ?? m
    return Number.isFinite(code) ? String.fromCodePoint(code) : m
  })
}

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

/**
 * HTML → 纯文本：剥离标签与多余空白，用于列表预览等纯文本展示场景。
 * 纯文本原样返回（统一压缩空白）。
 */
export function htmlToText(text: string | null | undefined): string {
  const t = (text ?? '').trim()
  if (!t) return ''
  // 块级元素结束标签与 <br> 前补空格，避免相邻块文本粘连（如 </p><p> 连成一段）
  const spaced = t.replace(
    /<\/(?:p|div|h[1-6]|li|blockquote|pre|tr)>|<br\s*\/?>/gi,
    ' $&',
  )
  let plain = spaced
  if (looksLikeHtml(spaced)) {
    if (typeof document !== 'undefined') {
      const div = document.createElement('div')
      div.innerHTML = spaced
      plain = div.textContent ?? ''
    } else {
      // 非浏览器环境（SSR/测试）正则兜底
      plain = spaced.replace(/<[^>]*>/g, '')
    }
  }
  return plain.replace(/\s+/g, ' ').trim()
}
