import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import MarkdownWorkspace from './MarkdownWorkspace.vue'

describe('MarkdownWorkspace', () => {
  it('uses double chevrons for the preview toggle', async () => {
    const wrapper = mount(MarkdownWorkspace, {
      props: {
        modelValue: '# 标题',
        collapsed: false,
      },
      global: {
        stubs: {
          MdEditor: true,
          MdPreview: true,
          'md-editor': { template: '<div />' },
          'md-preview': { template: '<div />' },
        },
      },
    })

    const toggle = wrapper.get('button.preview-toggle')
    expect(toggle.text()).toBe('»')
    expect(toggle.attributes('aria-label')).toBe('收起实时预览')
    expect(toggle.attributes('title')).toBe('收起实时预览')

    await wrapper.setProps({ collapsed: true })

    expect(toggle.text()).toBe('«')
    expect(toggle.attributes('aria-label')).toBe('展开实时预览')
    expect(toggle.attributes('title')).toBe('展开实时预览')
  })
})
