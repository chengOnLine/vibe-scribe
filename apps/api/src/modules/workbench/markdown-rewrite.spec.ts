import {
  assembleRewrite,
  buildRewriteBlocks,
  hashMarkdown,
  normalizeMarkdown,
  splitMarkdownBlocks,
} from './markdown-rewrite'

describe('markdown rewrite', () => {
  const before = '# 标题\n\n第一段。\n\n- A\n- B\n\n```ts\nconst a = 1\n```'
  const after = '# 新标题\n\n第一段。\n\n- A\n- C\n\n```ts\nconst a = 1\n```'

  it('keeps lists and fenced code as atomic blocks', () => {
    expect(splitMarkdownBlocks(before).map((item) => item.kind)).toEqual([
      'heading',
      'paragraph',
      'list',
      'code',
    ])
  })

  it('creates stable modified blocks', () => {
    const first = buildRewriteBlocks(before, after)
    const second = buildRewriteBlocks(before, after)
    expect(first).toEqual(second)
    expect(first.filter((item) => item.changeType === 'modified')).toHaveLength(2)
  })

  it('assembles accepted and rejected blocks without trusting client markdown', () => {
    const blocks = buildRewriteBlocks(before, after)
    const changed = blocks.filter((item) => item.changeType !== 'unchanged')
    expect(assembleRewrite(blocks, changed.map((item) => item.id))).toBe(
      normalizeMarkdown(after),
    )
    expect(assembleRewrite(blocks, [])).toBe(normalizeMarkdown(before))
  })

  it('normalizes line endings before hashing', () => {
    expect(hashMarkdown('a\r\n\r\nb')).toBe(hashMarkdown('a\n\nb'))
  })
})
