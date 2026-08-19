import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ArticleGroupsSidebar from './ArticleGroupsSidebar.vue'

const groups = [
  { id: 'g-1', name: '选题储备', color: null, createdAt: '', updatedAt: '', articleCount: 3 },
  { id: 'g-2', name: '待发布', color: '#4d7c6f', createdAt: '', updatedAt: '', articleCount: 0 },
]

function mountSidebar(props: { groups: typeof groups; selectedGroupId: string | null }) {
  return mount(ArticleGroupsSidebar, { props })
}

describe('ArticleGroupsSidebar', () => {
  it('渲染分组列表与文章数徽标，点击选中分组', async () => {
    const wrapper = mountSidebar({ groups, selectedGroupId: null })
    const items = wrapper.findAll('[data-testid="group-item"]')
    expect(items).toHaveLength(3) // 全部 + 2 个分组
    expect(items[1].text()).toContain('选题储备')
    expect(items[1].text()).toContain('3')

    await items[1].trigger('click')
    expect(wrapper.emitted('select')).toEqual([['g-1']])
  })

  it('点击分组始终 emit 其 groupId（取消选中由父层 selectGroup 处理）', async () => {
    const wrapper = mountSidebar({ groups, selectedGroupId: 'g-1' })
    await wrapper.findAll('[data-testid="group-item"]')[1].trigger('click')
    expect(wrapper.emitted('select')).toEqual([['g-1']])
  })

  it('新建分组按钮触发 create 事件', async () => {
    const wrapper = mountSidebar({ groups, selectedGroupId: null })
    await wrapper.get('[data-testid="create-group"]').trigger('click')
    expect(wrapper.emitted('create')).toHaveLength(1)
  })

  it('每行提供删除按钮（二次确认由 NPopconfirm 处理）', async () => {
    const wrapper = mountSidebar({ groups, selectedGroupId: null })
    const delButtons = wrapper.findAll('button.group-del')
    expect(delButtons).toHaveLength(2)
    expect(delButtons[0].attributes('aria-label')).toBe('删除分组')
  })
})
