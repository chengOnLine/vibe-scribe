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
})
