import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ArticleSettingsPanel from './ArticleSettingsPanel.vue'

describe('ArticleSettingsPanel', () => {
  it('uses an icon-only accessible control for expanding article settings', () => {
    const wrapper = mount(ArticleSettingsPanel, {
      props: { tags: [], coverImages: [], archived: false },
      global: {
        stubs: {
          NButton: { template: '<button><slot /></button>' },
          NImage: { template: '<span />' },
          NUpload: { template: '<div><slot /></div>' },
          TagInput: { template: '<input />' },
        },
      },
    })

    const summary = wrapper.get('.settings-summary')
    expect(summary.text()).not.toContain('展开')
    expect(summary.text()).not.toContain('收起')
    expect(summary.attributes('aria-expanded')).toBe('false')
    expect(summary.find('.summary-toggle').attributes('aria-hidden')).toBe('true')
  })
})
