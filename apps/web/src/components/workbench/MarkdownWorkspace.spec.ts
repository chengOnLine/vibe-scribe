import { shallowMount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import MarkdownWorkspace from './MarkdownWorkspace.vue'

describe('MarkdownWorkspace', () => {
  it('places the preview toggle immediately after the theme selector', () => {
    const wrapper = shallowMount(MarkdownWorkspace, {
      props: {
        modelValue: '# 标题',
        collapsed: false,
      },
      global: {
      },
    })

    const toolbar = wrapper.get('.preview-toolbar')
    expect(toolbar.element.children[0].tagName).toBe('SELECT')
    expect(toolbar.element.children[1]).toBe(wrapper.get('button.preview-toggle').element)
  })

  it('uses double chevrons for the preview toggle', async () => {
    const wrapper = shallowMount(MarkdownWorkspace, {
      props: {
        modelValue: '# 标题',
        collapsed: false,
      },
      global: {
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
