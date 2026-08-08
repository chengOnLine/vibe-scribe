import { load } from 'cheerio'

/** cheerio 节点元素最小结构（避免依赖 cheerio 传递类型导出） */
interface HtmlElement {
  tagName?: string
  attribs: Record<string, string>
}

/**
 * 抓取正文 HTML 清洗工具：来源 HTML 不可信，入库前统一白名单过滤。
 * - 保留富文本结构与图片（p/h1-6/pre/code/table/img/a/strong…）
 * - 整体移除 script/style/iframe 等危险或不可展示标签
 * - 白名单外标签剥壳（保留文本与子元素）
 * - 仅保留白名单属性，剥除 on* 事件、style、class 等
 * 供各采集器（掘金等）复用，保证前端 v-html 渲染安全。
 */

/** 允许保留展示的标签白名单 */
const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'pre',
  'code',
  'blockquote',
  'ul',
  'ol',
  'li',
  'img',
  'a',
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
  'span',
  'hr',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'figure',
  'figcaption',
])

/** 整体移除（连同内容）的危险/不可展示标签 */
const DROP_TAGS = new Set([
  'script',
  'style',
  'noscript',
  'iframe',
  'frame',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'select',
  'textarea',
  'option',
  'link',
  'meta',
  'base',
  'template',
  'svg',
  'math',
  'audio',
  'video',
  'canvas',
  'source',
  'track',
])

/** 各标签允许保留的属性白名单（未列出的标签仅保留元素，无属性） */
const ALLOWED_ATTRS: Record<string, string[]> = {
  img: ['src', 'alt'],
  a: ['href'],
}

/** URL 安全校验：拒绝 javascript:/vbscript:/data: 等伪协议 */
function isSafeUrl(value: string): boolean {
  const v = value.trim().toLowerCase()
  return !/^(javascript|vbscript|data):/.test(v)
}

export function sanitizeArticleHtml(html: string): string {
  const $ = load(html)

  // 1. 整体移除危险/不可展示标签（连同内容）
  $(Array.from(DROP_TAGS).join(',')).remove()

  // 2. 白名单外标签剥壳：用其内容替换自身（div/section/font 等保留文本）
  $('body *').each((_, el) => {
    const tag = (el as HtmlElement).tagName?.toLowerCase() ?? ''
    if (!ALLOWED_TAGS.has(tag)) {
      $(el).replaceWith($(el).contents())
    }
  })

  // 3. 白名单标签按属性白名单清洗 + URL 二次校验
  $('body *').each((_, el) => {
    const $el = $(el)
    const tag = (el as HtmlElement).tagName?.toLowerCase() ?? ''
    const allowed = ALLOWED_ATTRS[tag] ?? []
    for (const attr of Object.keys((el as HtmlElement).attribs ?? {})) {
      if (!allowed.includes(attr)) $el.removeAttr(attr)
    }
    // 链接强制新窗口打开并校验协议
    if (tag === 'a') {
      const href = $el.attr('href')
      if (!href || !isSafeUrl(href)) $el.removeAttr('href')
      else {
        $el.attr('target', '_blank')
        $el.attr('rel', 'noopener noreferrer')
      }
    }
    if (tag === 'img') {
      const src = $el.attr('src')
      if (!src || !isSafeUrl(src)) $el.removeAttr('src')
    }
  })

  return $('body').html() ?? ''
}
