import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CoverImageLibraryModal from './CoverImageLibraryModal.vue'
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

describe('CoverImageLibraryModal', () => {
  beforeEach(() => {
    vi.mocked(materialApi.list).mockReset()
    vi.mocked(materialApi.list).mockResolvedValue({
      data: {
        items: [
          {
            id: 'pack-1',
            title: '素材包',
            mediaFiles: [
              { id: 'img-1', kind: 'image', name: 'cover.png', url: '/uploads/cover.png', sortOrder: 0, createdAt: '2026-08-17' },
              { id: 'video-1', kind: 'video', name: 'clip.mp4', url: '/uploads/clip.mp4', sortOrder: 1, createdAt: '2026-08-17' },
            ],
          },
        ],
      },
    } as never)
  })

  it('loads image media packs lazily when first opened', async () => {
    const wrapper = mount(CoverImageLibraryModal, {
      props: {
        show: false,
        selectedIds: ['img-1'],
      },
      global: {
        stubs: {
          NModal: { template: '<div><slot /></div>' },
          NImage: { template: '<img />' },
          NEmpty: true,
          NSpin: { template: '<div><slot /></div>' },
          NButton: { template: '<button><slot /></button>' },
        },
      },
    })

    expect(materialApi.list).not.toHaveBeenCalled()

    await wrapper.setProps({ show: true })
    await flushAsync()

    expect(materialApi.list).toHaveBeenCalledWith({
      page: 1,
      pageSize: 50,
      type: 'media_pack',
    })
  })
})
