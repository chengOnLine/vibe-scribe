import { shallowMount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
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

  it('renders a draggable divider between editor and preview', () => {
    const wrapper = shallowMount(MarkdownWorkspace, {
      props: { modelValue: '# 标题', collapsed: false },
      global: {},
    })

    const divider = wrapper.get('.pane-divider')
    expect(divider.attributes('role')).toBe('separator')
    expect(divider.attributes('aria-orientation')).toBe('vertical')
    expect(divider.attributes('aria-label')).toBe('调整编辑区与预览区宽度')
  })

  it('dragging the divider resizes the two panes', async () => {
    const wrapper = shallowMount(MarkdownWorkspace, {
      props: { modelValue: '# 标题', collapsed: false },
      global: {},
    })

    const panes = wrapper.get('.markdown-panes')
    const divider = wrapper.get('.pane-divider')
    vi.spyOn(panes.element, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 800,
      bottom: 100,
      width: 800,
      height: 100,
      x: 0,
      y: 0,
    } as DOMRect)

    await divider.trigger('mousedown', { clientX: 400 })
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 600 }))
    window.dispatchEvent(new MouseEvent('mouseup'))
    await wrapper.vm.$nextTick()

    // 编辑区比例 = (600 - 0) / 800 = 0.75 → CSS 变量 75%
    expect(panes.attributes('style')).toContain('--vs-editor-width')
    expect(panes.attributes('style')).toContain('75%')
  })
})
