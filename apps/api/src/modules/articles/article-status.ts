import { ArticleStatus } from '@vibe-scribe/shared'

/**
 * 文章状态机纯函数（MVP vNext §6）
 * 状态：idea → ready_to_draft → draft → completed → archived
 * 规则：
 * - 灵感/待起稿 用户输入正文 → 草稿
 * - 标记完成必须正文非空（在 service 层校验）
 * - 归档保存归档前状态；恢复回到归档前状态（service 层处理）
 */

export type ArticleStatusAction =
  | 'save' // 普通自动保存，正文非空且处于灵感/待起稿 → 草稿
  | 'save_draft' // 显式保存为草稿
  | 'complete' // 标记完成
  | 'archive' // 归档
  | 'restore' // 恢复

/** 计算保存后的目标状态（archive/restore 由 service 处理归档前状态） */
export function transitionArticleStatus(
  current: ArticleStatus,
  action: ArticleStatusAction,
  hasBody: boolean,
): ArticleStatus {
  switch (action) {
    case 'save_draft':
      return ArticleStatus.Draft
    case 'complete':
      // 标记完成在 service 层校验正文，这里仅表达已完成
      return hasBody ? ArticleStatus.Completed : ArticleStatus.Draft
    case 'archive':
      return ArticleStatus.Archived
    case 'restore':
      return ArticleStatus.Draft
    case 'save':
      if (
        (current === ArticleStatus.Idea ||
          current === ArticleStatus.ReadyToDraft) &&
        hasBody
      ) {
        return ArticleStatus.Draft
      }
      // 已完成文章被继续编辑 → 回到草稿
      if (current === ArticleStatus.Completed && hasBody) {
        return ArticleStatus.Draft
      }
      return current
  }
}

/** 判断用户输入正文后是否应自动推进状态 */
export function shouldPromoteToDraft(current: ArticleStatus, hasBody: boolean): boolean {
  return (
    hasBody &&
    (current === ArticleStatus.Idea ||
      current === ArticleStatus.ReadyToDraft ||
      current === ArticleStatus.Completed)
  )
}
