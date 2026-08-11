import type { Opportunity } from '@vibe-scribe/shared'

const REVIEW_LABELS: Record<string, string> = {
  verified: '已核验',
  needs_review: '待核验',
  degraded: '降级推荐',
}

export function opportunitySourceSummary(
  opportunity: Pick<Opportunity, 'verificationStatus' | 'hotspots'>,
) {
  const sources = new Set(
    opportunity.hotspots
      .map((item) => item.sourceText?.trim())
      .filter((item): item is string => Boolean(item)),
  )
  return {
    sourceCount: sources.size,
    label:
      REVIEW_LABELS[opportunity.verificationStatus] ??
      REVIEW_LABELS.needs_review,
  }
}
