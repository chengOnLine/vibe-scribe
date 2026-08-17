import type { RewriteDiffBlock } from '@vibe-scribe/shared'

export type ReviewDecision = 'pending' | 'accepted' | 'rejected'
export type ReviewDecisionMap = Record<string, ReviewDecision>

export function createReviewState(blocks: RewriteDiffBlock[]): ReviewDecisionMap {
  return Object.fromEntries(
    blocks
      .filter((block) => block.changeType !== 'unchanged')
      .map((block) => [block.id, 'pending' as const]),
  )
}

export function setAllDecisions(
  state: ReviewDecisionMap,
  decision: Exclude<ReviewDecision, 'pending'>,
): ReviewDecisionMap {
  return Object.fromEntries(
    Object.entries(state).map(([id, current]) => [
      id,
      current === 'pending' ? decision : current,
    ]),
  )
}

export function acceptedBlockIds(state: ReviewDecisionMap): string[] {
  return Object.entries(state)
    .filter(([, decision]) => decision === 'accepted')
    .map(([id]) => id)
}

export function resolveReviewMarkdown(
  blocks: RewriteDiffBlock[],
  state: ReviewDecisionMap,
): string {
  return blocks
    .map((block) =>
      block.changeType === 'unchanged' || state[block.id] === 'accepted'
        ? block.proposedMarkdown
        : block.originalMarkdown,
    )
    .filter(Boolean)
    .join('\n\n')
    .trim()
}
