import { createHash } from 'node:crypto'
import { RewriteChangeType, type RewriteDiffBlock } from '@vibe-scribe/shared'
import type { MarkdownBlockKind } from '@vibe-scribe/shared'

export interface MarkdownBlock {
  kind: MarkdownBlockKind
  markdown: string
}

export function normalizeMarkdown(markdown: string): string {
  return markdown.replace(/\r\n?/g, '\n').trim()
}

export function hashMarkdown(markdown: string): string {
  return createHash('sha256').update(normalizeMarkdown(markdown)).digest('hex')
}

export function splitMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const source = normalizeMarkdown(markdown)
  if (!source) return []

  const lines = source.split('\n')
  const blocks: MarkdownBlock[] = []
  const heading = /^ {0,3}#{1,6}\s+/
  const list = /^ {0,3}(?:[-+*]|\d+[.)])\s+/
  const quote = /^ {0,3}>\s?/
  const image = /^\s*!\[[^\]]*\]\([^)]*\)\s*$/
  const tableDivider = /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/
  const fence = /^ {0,3}(`{3,}|~{3,})/
  let index = 0

  const push = (kind: MarkdownBlockKind, start: number, end: number) => {
    blocks.push({ kind, markdown: lines.slice(start, end).join('\n').trimEnd() })
    index = end
  }

  while (index < lines.length) {
    if (!lines[index].trim()) {
      index += 1
      continue
    }

    const start = index
    const openingFence = lines[index].match(fence)?.[1]
    if (openingFence) {
      index += 1
      while (index < lines.length) {
        const closing = lines[index].match(fence)?.[1]
        index += 1
        if (
          closing?.[0] === openingFence[0] &&
          closing.length >= openingFence.length
        ) {
          break
        }
      }
      push('code', start, index)
      continue
    }

    if (heading.test(lines[index])) {
      push('heading', start, start + 1)
      continue
    }
    if (image.test(lines[index])) {
      push('image', start, start + 1)
      continue
    }
    if (
      index + 1 < lines.length &&
      lines[index].includes('|') &&
      tableDivider.test(lines[index + 1])
    ) {
      index += 2
      while (
        index < lines.length &&
        lines[index].trim() &&
        lines[index].includes('|')
      ) {
        index += 1
      }
      push('table', start, index)
      continue
    }
    if (list.test(lines[index])) {
      index += 1
      while (
        index < lines.length &&
        lines[index].trim() &&
        (list.test(lines[index]) || /^\s{2,}\S/.test(lines[index]))
      ) {
        index += 1
      }
      push('list', start, index)
      continue
    }
    if (quote.test(lines[index])) {
      index += 1
      while (index < lines.length && quote.test(lines[index])) index += 1
      push('quote', start, index)
      continue
    }

    index += 1
    while (
      index < lines.length &&
      lines[index].trim() &&
      !heading.test(lines[index]) &&
      !list.test(lines[index]) &&
      !quote.test(lines[index]) &&
      !image.test(lines[index]) &&
      !fence.test(lines[index])
    ) {
      index += 1
    }
    push('paragraph', start, index)
  }

  return blocks
}

export function buildRewriteBlocks(
  originalMarkdown: string,
  proposedMarkdown: string,
): RewriteDiffBlock[] {
  const before = splitMarkdownBlocks(originalMarkdown)
  const after = splitMarkdownBlocks(proposedMarkdown)
  const key = (block: MarkdownBlock) => `${block.kind}\0${block.markdown}`
  const lcs = Array.from({ length: before.length + 1 }, () =>
    Array<number>(after.length + 1).fill(0),
  )

  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      lcs[i][j] =
        key(before[i]) === key(after[j])
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }

  type Operation = {
    type: 'same' | 'delete' | 'add'
    block: MarkdownBlock
  }
  const operations: Operation[] = []
  let beforeIndex = 0
  let afterIndex = 0
  while (beforeIndex < before.length || afterIndex < after.length) {
    if (
      beforeIndex < before.length &&
      afterIndex < after.length &&
      key(before[beforeIndex]) === key(after[afterIndex])
    ) {
      operations.push({ type: 'same', block: before[beforeIndex] })
      beforeIndex += 1
      afterIndex += 1
    } else if (
      beforeIndex < before.length &&
      (afterIndex === after.length ||
        lcs[beforeIndex + 1][afterIndex] >= lcs[beforeIndex][afterIndex + 1])
    ) {
      operations.push({ type: 'delete', block: before[beforeIndex] })
      beforeIndex += 1
    } else {
      operations.push({ type: 'add', block: after[afterIndex] })
      afterIndex += 1
    }
  }

  const output: RewriteDiffBlock[] = []
  let operationIndex = 0
  const emit = (
    kind: MarkdownBlockKind,
    changeType: RewriteDiffBlock['changeType'],
    original: string,
    proposed: string,
  ) => {
    const index = output.length
    const id = createHash('sha256')
      .update(`${index}\0${kind}\0${original}\0${proposed}`)
      .digest('hex')
      .slice(0, 16)
    output.push({
      id,
      kind,
      changeType,
      originalMarkdown: original,
      proposedMarkdown: proposed,
    })
  }

  while (operationIndex < operations.length) {
    const operation = operations[operationIndex]
    if (operation.type === 'same') {
      emit(
        operation.block.kind,
        RewriteChangeType.Unchanged,
        operation.block.markdown,
        operation.block.markdown,
      )
      operationIndex += 1
      continue
    }

    const removed: MarkdownBlock[] = []
    const added: MarkdownBlock[] = []
    while (
      operationIndex < operations.length &&
      operations[operationIndex].type !== 'same'
    ) {
      const current = operations[operationIndex]
      if (current.type === 'delete') removed.push(current.block)
      if (current.type === 'add') added.push(current.block)
      operationIndex += 1
    }
    const original = removed.map((block) => block.markdown).join('\n\n')
    const proposed = added.map((block) => block.markdown).join('\n\n')
    emit(
      added[0]?.kind ?? removed[0]?.kind ?? 'paragraph',
      removed.length && added.length
        ? RewriteChangeType.Modified
        : removed.length
          ? RewriteChangeType.Deleted
          : RewriteChangeType.Added,
      original,
      proposed,
    )
  }

  return output
}

export function assembleRewrite(
  blocks: RewriteDiffBlock[],
  acceptedBlockIds: string[],
): string {
  const accepted = new Set(acceptedBlockIds)
  const known = new Set(
    blocks
      .filter((block) => block.changeType !== RewriteChangeType.Unchanged)
      .map((block) => block.id),
  )
  if (acceptedBlockIds.some((id) => !known.has(id))) {
    throw new Error('存在无效的变化块')
  }

  return normalizeMarkdown(
    blocks
      .map((block) =>
        block.changeType === RewriteChangeType.Unchanged || accepted.has(block.id)
          ? block.proposedMarkdown
          : block.originalMarkdown,
      )
      .filter(Boolean)
      .join('\n\n'),
  )
}
