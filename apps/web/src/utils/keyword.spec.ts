import { describe, expect, it } from 'vitest'
import {
  formatKeywordText,
  mergeKeywords,
  parseKeywordText,
  splitKeywords,
} from './keyword'

describe('keyword 关键词 chip 解析', () => {
  it('按中英文逗号与空格切分并去空', () => {
    expect(splitKeywords('AI, 写作 ， 效率')).toEqual(['AI', '写作', '效率'])
  })

  it('空串与纯空白不产生标签', () => {
    expect(splitKeywords('  ,  ')).toEqual([])
  })

  it('mergeKeywords 去重', () => {
    expect(mergeKeywords(['AI'], 'AI， 写作')).toEqual(['AI', '写作'])
  })

  it('mergeKeywords 遵守上限', () => {
    const existing = ['t1', 't2']
    const result = mergeKeywords(existing, 'a,b,c,d,e,f,g,h,i,j,k,l,m,n,o,p,q,r,s,t,u,v', 5)
    expect(result).toEqual(['t1', 't2', 'a', 'b', 'c'])
  })
  it('parseKeywordText parses comma and newline separated keywords with dedupe', () => {
    expect(parseKeywordText('AI, Codex\nAI，Cursor')).toEqual([
      'AI',
      'Codex',
      'Cursor',
    ])
  })

  it('formatKeywordText writes one keyword per line', () => {
    expect(formatKeywordText(['AI', 'Codex'])).toBe('AI\nCodex')
  })
})
