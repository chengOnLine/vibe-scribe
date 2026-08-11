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

export function opportunityStatusHint(
  opportunity: Pick<Opportunity, 'degraded' | 'warnings'>,
) {
  if (!opportunity.degraded && !opportunity.warnings.length) return null

  const technicalDetails = opportunity.warnings
    .map((warning) => {
      const match = warning.match(/(?:模型调用失败|timeout|529|429|5\d\d).*/i)
      return match?.[0] ?? null
    })
    .filter((item): item is string => Boolean(item))

  const detail = [
    opportunity.degraded
      ? 'AI 暂不可用，已按你的内容策略和热点规则生成。'
      : '推荐生成时有提示信息。',
    technicalDetails.length ? `技术信息：${technicalDetails.join('；')}` : '',
  ]
    .filter(Boolean)
    .join('')

  return {
    label: opportunity.degraded ? '规则生成' : '需留意',
    detail,
  }
}
