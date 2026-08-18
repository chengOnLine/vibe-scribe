import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ArticleSettingsPanel from './ArticleSettingsPanel.vue'

describe('ArticleSettingsPanel', () => {
  it('uses double chevrons for the settings summary toggle', async () => {
    const wrapper = mount(ArticleSettingsPanel, {
      props: {
        tags: [],
        coverImages: [],
        archived: false,
      },
      global: {
        stubs: {
          NButton: { template: '<button><slot /></button>' },
          NImage: true,
          NUpload: { template: '<div><slot /></div>' },
          TagInput: true,
        },
      },
    })

    const summary = wrapper.get('button.settings-summary')
    expect(summary.get('.summary-toggle .chevron-icon').text()).toBe('»')
    expect(summary.text()).not.toContain('展开')
    expect(summary.attributes('aria-label')).toBe('展开文章设置')

    await summary.trigger('click')

    expect(summary.get('.summary-toggle .chevron-icon').text()).toBe('«')
    expect(summary.text()).not.toContain('收起')
    expect(summary.attributes('aria-label')).toBe('收起文章设置')
  })
})
