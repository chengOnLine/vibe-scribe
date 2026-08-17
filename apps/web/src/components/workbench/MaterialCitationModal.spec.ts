import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MaterialCitationModal from './MaterialCitationModal.vue'
import { materialApi } from '@/services/material.api'

vi.mock('@/services/material.api', () => ({
  materialApi: {
    list: vi.fn(),
  },
}))

async function flushAsync() {
  await Promise.resolve()
  await Promise.resolve()
}

describe('MaterialCitationModal', () => {
  beforeEach(() => {
    vi.mocked(materialApi.list).mockReset()
    vi.mocked(materialApi.list).mockResolvedValue({ data: { items: [], total: 0 } } as never)
  })

  it('loads materials lazily when first opened', async () => {
    const wrapper = mount(MaterialCitationModal, {
      props: {
        show: false,
        referencedIds: ['mat-1'],
      },
      global: {
        stubs: {
          NModal: { template: '<div><slot /></div>' },
          NInput: { template: '<input />' },
          NSpin: { template: '<div><slot /></div>' },
          NCheckboxGroup: { template: '<div><slot /></div>' },
          NCheckbox: { template: '<input type="checkbox" />' },
          NPagination: true,
          NButton: { template: '<button><slot /></button>' },
        },
      },
    })

    expect(materialApi.list).not.toHaveBeenCalled()

    await wrapper.setProps({ show: true })
    await flushAsync()

    expect(materialApi.list).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      keyword: undefined,
    })
  })
})
