import { describe, expect, it } from 'vitest'
import {
  extractFirstImageUrl,
  htmlToText,
  looksLikeHtml,
  plainTextToHtml,
} from './richText'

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

describe('extractFirstImageUrl 取正文首图', () => {
  it('空串 / 无图片返回 undefined', () => {
    expect(extractFirstImageUrl('')).toBeUndefined()
    expect(extractFirstImageUrl(null)).toBeUndefined()
    expect(extractFirstImageUrl('<p>纯文本正文</p>')).toBeUndefined()
  })

  it('提取第一个 <img> 的 src', () => {
    const html = '<p>文字</p><img src="/uploads/a.jpg"><img src="/uploads/b.jpg">'
    expect(extractFirstImageUrl(html)).toBe('/uploads/a.jpg')
  })

  it('兼容单引号 / 无引号属性', () => {
    expect(extractFirstImageUrl("<img src='/x/1.png'>")).toBe('/x/1.png')
    expect(extractFirstImageUrl('<img src=/x/2.png>')).toBe('/x/2.png')
  })

  it('兼容带协议与查询参数的 src', () => {
    const html = '<img src="https://example.com/cover.png?v=1&w=200">'
    expect(extractFirstImageUrl(html)).toBe('https://example.com/cover.png?v=1&w=200')
  })

  it('图片在标签属性中出现但不匹配（占位 data uri 兜底）', () => {
    expect(extractFirstImageUrl('<img src="data:image/gif;base64,R0lGOD">')).toBe(
      'data:image/gif;base64,R0lGOD',
    )
  })

  it('解码 src 中的 HTML 实体（&amp; → &），带签名参数的 URL 才能被浏览器请求', () => {
    const html =
      '<img src="https://img.example.com/a.webp?rk3s=x&amp;x-expires=1&amp;x-signature=abc">'
    expect(extractFirstImageUrl(html)).toBe(
      'https://img.example.com/a.webp?rk3s=x&x-expires=1&x-signature=abc',
    )
  })
})
