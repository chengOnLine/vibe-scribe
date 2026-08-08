import { describe, expect, it } from 'vitest'
import { htmlToText, looksLikeHtml, plainTextToHtml } from './richText'

describe('plainTextToHtml 纯文本 → HTML 段落', () => {
  it('空串 / 空白返回空串', () => {
    expect(plainTextToHtml('')).toBe('')
    expect(plainTextToHtml(null)).toBe('')
    expect(plainTextToHtml('   ')).toBe('')
  })

  it('单段文本包进 <p>', () => {
    expect(plainTextToHtml('你好，这是正文。')).toBe('<p>你好，这是正文。</p>')
  })

  it('空行分段生成多个 <p>', () => {
    const html = plainTextToHtml('第一段。\n\n第二段。')
    expect(html).toBe('<p>第一段。</p><p>第二段。</p>')
  })

  it('段内单换行转 <br>', () => {
    expect(plainTextToHtml('第一行\n第二行')).toBe('<p>第一行<br>第二行</p>')
  })

  it('已是 HTML 原样返回', () => {
    const html = '<h2>小节</h2><p>正文内容</p>'
    expect(plainTextToHtml(html)).toBe(html)
  })

  it('含 < 符号的文本被转义', () => {
    expect(plainTextToHtml('1 < 2')).toBe('<p>1 &lt; 2</p>')
  })
})

describe('looksLikeHtml', () => {
  it('识别常见富文本标签', () => {
    expect(looksLikeHtml('<p>hi</p>')).toBe(true)
    expect(looksLikeHtml('<h1>标题</h1>')).toBe(true)
    expect(looksLikeHtml('<br>')).toBe(true)
  })

  it('纯文本不是 HTML', () => {
    expect(looksLikeHtml('普通文本正文')).toBe(false)
  })
})

describe('htmlToText HTML → 纯文本', () => {
  it('空串 / 空白返回空串', () => {
    expect(htmlToText('')).toBe('')
    expect(htmlToText(null)).toBe('')
    expect(htmlToText('   ')).toBe('')
  })

  it('剥离标签并压缩空白', () => {
    expect(htmlToText('<p>第一段</p><p>第二段</p>')).toBe('第一段 第二段')
  })

  it('含图片/强调只留文本', () => {
    expect(htmlToText('<h2>标题</h2><p>正文 <strong>加粗</strong></p><img src="x.png">')).toBe(
      '标题 正文 加粗',
    )
  })

  it('纯文本原样返回并压缩空白', () => {
    expect(htmlToText('  多   个   空格 ')).toBe('多 个 空格')
  })
})
