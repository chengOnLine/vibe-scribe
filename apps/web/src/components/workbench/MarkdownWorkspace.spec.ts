import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import MarkdownWorkspace from './MarkdownWorkspace.vue'

describe('MarkdownWorkspace', () => {
  it('uses an icon-only accessible control for preview collapse', () => {
    const wrapper = mount(MarkdownWorkspace, {
      props: { modelValue: '# 标题', collapsed: false },
      global: {
        stubs: {
          MdEditor: { template: '<div />' },
          MdPreview: { template: '<div />' },
        },
      },
    })

    const toggle = wrapper.get('.preview-toolbar button')
    expect(toggle.text()).not.toContain('展开')
    expect(toggle.text()).not.toContain('收起')
    expect(toggle.attributes('aria-label')).toBe('收起实时预览')
  })
})
