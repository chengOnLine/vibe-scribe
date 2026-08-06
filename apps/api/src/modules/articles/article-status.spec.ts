import { ArticleStatus } from '@vibe-scribe/shared'
import {
  shouldPromoteToDraft,
  transitionArticleStatus,
} from './article-status'

describe('article-status 状态机', () => {
  it('灵感输入正文 → 草稿', () => {
    expect(
      transitionArticleStatus(ArticleStatus.Idea, 'save', true),
    ).toBe(ArticleStatus.Draft)
  })

  it('待起稿输入正文 → 草稿', () => {
    expect(
      transitionArticleStatus(ArticleStatus.ReadyToDraft, 'save', true),
    ).toBe(ArticleStatus.Draft)
  })

  it('灵感无正文保存 → 保持灵感', () => {
    expect(
      transitionArticleStatus(ArticleStatus.Idea, 'save', false),
    ).toBe(ArticleStatus.Idea)
  })

  it('已完成继续编辑 → 回到草稿', () => {
    expect(
      transitionArticleStatus(ArticleStatus.Completed, 'save', true),
    ).toBe(ArticleStatus.Draft)
  })

  it('save_draft → 草稿', () => {
    expect(
      transitionArticleStatus(ArticleStatus.Idea, 'save_draft', false),
    ).toBe(ArticleStatus.Draft)
  })

  it('complete 有正文 → 已完成，无正文 → 保持草稿（校验在 service）', () => {
    expect(
      transitionArticleStatus(ArticleStatus.Draft, 'complete', true),
    ).toBe(ArticleStatus.Completed)
    expect(
      transitionArticleStatus(ArticleStatus.Draft, 'complete', false),
    ).toBe(ArticleStatus.Draft)
  })

  it('archive → 已归档', () => {
    expect(
      transitionArticleStatus(ArticleStatus.Draft, 'archive', true),
    ).toBe(ArticleStatus.Archived)
  })

  it('restore 默认回到草稿（service 层回归档前状态）', () => {
    expect(
      transitionArticleStatus(ArticleStatus.Archived, 'restore', false),
    ).toBe(ArticleStatus.Draft)
  })

  it('shouldPromoteToDraft 判断正确', () => {
    expect(shouldPromoteToDraft(ArticleStatus.Idea, true)).toBe(true)
    expect(shouldPromoteToDraft(ArticleStatus.Idea, false)).toBe(false)
    expect(shouldPromoteToDraft(ArticleStatus.Draft, true)).toBe(false)
    expect(shouldPromoteToDraft(ArticleStatus.Completed, true)).toBe(true)
  })
})
