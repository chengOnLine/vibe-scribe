import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import WorkbenchHeader from './WorkbenchHeader.vue'

describe('WorkbenchHeader', () => {
  it('uses an accessible native title input', async () => {
    const wrapper = mount(WorkbenchHeader, {
      props: {
        title: '旧标题',
        status: 'draft',
        characterCount: 12,
        referenceCount: 2,
        saveStatus: 'saved',
        archived: false,
      },
      global: {
        stubs: {
          StatusBadge: true,
          NButton: { template: '<button @click="$emit(\'click\', $event)"><slot /></button>' },
          NDropdown: true,
        },
      },
    })

    const input = wrapper.get('input[aria-label="文章标题"]')
    expect((input.element as HTMLInputElement).value).toBe('旧标题')

    await input.setValue('新标题')

    expect(wrapper.emitted('update:title')).toEqual([['新标题']])
  })

  it('provides a hide/show toggle and emits toggleCollapsed', async () => {
    const wrapper = mount(WorkbenchHeader, {
      props: {
        title: '标题',
        status: 'draft',
        characterCount: 12,
        referenceCount: 2,
        saveStatus: 'saved',
        archived: false,
        collapsed: false,
      },
      global: {
        stubs: {
          StatusBadge: true,
          NButton: { template: '<button @click="$emit(\'click\', $event)"><slot /></button>' },
          NDropdown: true,
        },
      },
    })

    const hideButton = wrapper.get('button[aria-label="收起顶部栏"]')
    expect(hideButton.attributes('title')).toBe('收起顶部栏')

    await hideButton.trigger('click')
    expect(wrapper.emitted('toggleCollapsed')).toEqual([[]])

    // 折叠态：隐藏标题输入与操作区，露出展开条
    await wrapper.setProps({ collapsed: true })
    expect(wrapper.find('input[aria-label="文章标题"]').exists()).toBe(false)
    const expandButton = wrapper.get('button[aria-label="展开顶部栏"]')
    expect(expandButton.attributes('title')).toBe('展开顶部栏')

    await expandButton.trigger('click')
    expect(wrapper.emitted('toggleCollapsed')).toHaveLength(2)
  })
})
