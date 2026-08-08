import { sanitizeArticleHtml } from './html-sanitize'

describe('sanitizeArticleHtml', () => {
  it('保留白名单富文本结构与图片', () => {
    const html =
      '<h2>标题</h2><p>正文 <strong>加粗</strong> <a href="https://example.com/x">链接</a></p>' +
      '<img src="https://p3.img.com/a.png" alt="示例图">'
    const out = sanitizeArticleHtml(html)
    expect(out).toContain('<h2>标题</h2>')
    expect(out).toContain('<strong>加粗</strong>')
    expect(out).toContain('href="https://example.com/x"')
    expect(out).toContain('<img src="https://p3.img.com/a.png" alt="示例图">')
  })

  it('移除 script/style/iframe 及事件/内联属性', () => {
    const html =
      '<p onclick="alert(1)" style="color:red" class="x">safe</p>' +
      '<script>alert(1)</script><style>x{}</style><iframe src="x"></iframe>'
    const out = sanitizeArticleHtml(html)
    expect(out).toContain('safe')
    expect(out).not.toContain('<script')
    expect(out).not.toContain('<style')
    expect(out).not.toContain('<iframe')
    expect(out).not.toContain('onclick')
    expect(out).not.toContain('style=')
    expect(out).not.toContain('class=')
  })

  it('白名单外标签剥壳保留文本', () => {
    const out = sanitizeArticleHtml('<div><section><span>文本</span></section></div>')
    expect(out).toContain('文本')
    expect(out).not.toContain('<div')
    expect(out).not.toContain('<section')
  })

  it('剥除 javascript: 伪协议链接', () => {
    const out = sanitizeArticleHtml('<a href="javascript:alert(1)">点我</a>')
    expect(out).not.toContain('javascript:')
  })

  it('链接强制新窗口打开并带安全 rel', () => {
    const out = sanitizeArticleHtml('<a href="https://juejin.cn/post/1">原文</a>')
    expect(out).toContain('target="_blank"')
    expect(out).toContain('rel="noopener noreferrer"')
  })

  it('保留代码块与表格', () => {
    const html =
      '<pre><code>const x = 1</code></pre>' +
      '<table><thead><tr><th>列</th></tr></thead><tbody><tr><td>值</td></tr></tbody></table>'
    const out = sanitizeArticleHtml(html)
    expect(out).toContain('<pre><code>const x = 1</code></pre>')
    expect(out).toContain('<table>')
    expect(out).toContain('<th>列</th>')
    expect(out).toContain('<td>值</td>')
  })

  it('空输入返回空字符串', () => {
    expect(sanitizeArticleHtml('')).toBe('')
  })
})
