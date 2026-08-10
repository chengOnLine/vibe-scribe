import { describe, expect, it } from 'vitest'
import {
  GenerationTargetType,
  OpportunityHotspotRole,
  OpportunityVerificationStatus,
  PublishingPlatform,
  VariantGenerationStatus,
} from './enums'

describe('multiplatform creation enums', () => {
  it('exposes stable API and database values', () => {
    expect(Object.values(PublishingPlatform)).toEqual([
      'xiaohongshu',
      'toutiao',
      'baijiahao',
    ])
    expect(Object.values(OpportunityVerificationStatus)).toEqual([
      'verified',
      'needs_review',
      'degraded',
    ])
    expect(Object.values(OpportunityHotspotRole)).toEqual([
      'primary',
      'context',
      'evidence',
    ])
    expect(Object.values(VariantGenerationStatus)).toEqual([
      'pending',
      'generating',
      'success',
      'failed',
    ])
    expect(GenerationTargetType.ArticleVariant).toBe('article_variant')
  })
})
