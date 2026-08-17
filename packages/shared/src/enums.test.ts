import { describe, expect, it } from 'vitest'
import {
  AiMessageRole,
  AiMessageStatus,
  ARTICLE_STATUS_LABELS,
  ArticleStatus,
  CONFIG_STATUS_LABELS,
  MATERIAL_SOURCE_LABELS,
  MATERIAL_STATUS_LABELS,
  MATERIAL_TYPE_LABELS,
  STYLE_STATUS_LABELS,
  StyleStatus,
  MaterialStatus,
  RewriteChangeType,
  RewriteProposalStatus,
} from './enums'

describe('shared 枚举与中文标签一致性', () => {
  it('文章状态标签覆盖全部枚举值', () => {
    const values = Object.values(ArticleStatus) as string[]
    expect(Object.keys(ARTICLE_STATUS_LABELS).sort()).toEqual([...values].sort())
  })

  it('文章状态包含规范基线 5 态', () => {
    expect(ArticleStatus.Idea).toBe('idea')
    expect(ArticleStatus.ReadyToDraft).toBe('ready_to_draft')
    expect(ArticleStatus.Draft).toBe('draft')
    expect(ArticleStatus.Completed).toBe('completed')
    expect(ArticleStatus.Archived).toBe('archived')
  })

  it('风格状态标签覆盖草稿/启用/停用/归档', () => {
    const values = Object.values(StyleStatus) as string[]
    expect(Object.keys(STYLE_STATUS_LABELS).sort()).toEqual([...values].sort())
    expect(STYLE_STATUS_LABELS[StyleStatus.Draft]).toBe('草稿')
    expect(STYLE_STATUS_LABELS[StyleStatus.Archived]).toBe('已归档')
  })

  it('素材状态标签覆盖可用/停用/归档', () => {
    const values = Object.values(MaterialStatus) as string[]
    expect(Object.keys(MATERIAL_STATUS_LABELS).sort()).toEqual([...values].sort())
  })

  it('通用启停标签为 启用/停用', () => {
    expect(CONFIG_STATUS_LABELS.active).toBe('启用')
    expect(CONFIG_STATUS_LABELS.disabled).toBe('停用')
  })

  it('素材类型与来源标签存在', () => {
    expect(MATERIAL_TYPE_LABELS.article).toBe('文章素材')
    expect(MATERIAL_TYPE_LABELS.media_pack).toBe('媒体包')
    expect(MATERIAL_SOURCE_LABELS.manual_upload).toBe('人工上传')
    expect(MATERIAL_SOURCE_LABELS.hotspot_radar).toBe('热点雷达')
  })
})

describe('workbench rewrite enums', () => {
  it('keeps API and Prisma values stable', () => {
    expect(Object.values(RewriteProposalStatus)).toEqual([
      'pending',
      'applied',
      'rejected',
      'expired',
    ])
    expect(Object.values(RewriteChangeType)).toEqual([
      'unchanged',
      'added',
      'deleted',
      'modified',
    ])
    expect(Object.values(AiMessageRole)).toEqual(['user', 'assistant'])
    expect(Object.values(AiMessageStatus)).toEqual(['success', 'failed'])
  })
})
