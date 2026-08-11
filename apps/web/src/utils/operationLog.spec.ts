import { describe, expect, it } from 'vitest'
import {
  operationActionLabel,
  operationActorLabel,
  operationActorTagType,
  operationModuleLabel,
  operationResultLabel,
  operationResultTagType,
  safeStringify,
} from './operationLog'
import type { OperationLogFacets } from '@vibe-scribe/shared'

describe('operationResultLabel', () => {
  it('成功映射为 成功', () => {
    expect(operationResultLabel('success')).toBe('成功')
  })

  it('失败映射为 失败', () => {
    expect(operationResultLabel('failed')).toBe('失败')
  })

  it('部分成功映射为 部分成功', () => {
    expect(operationResultLabel('partial_success')).toBe('部分成功')
  })
})

describe('operationActorLabel', () => {
  it('用户主体映射为 用户', () => {
    expect(operationActorLabel('user')).toBe('用户')
  })

  it('AI 主体映射为 AI', () => {
    expect(operationActorLabel('ai')).toBe('AI')
  })

  it('系统主体映射为 系统', () => {
    expect(operationActorLabel('system')).toBe('系统')
  })

  it('定时任务主体映射为 定时任务', () => {
    expect(operationActorLabel('scheduled_task')).toBe('定时任务')
  })
})

describe('operationResultTagType', () => {
  it('成功对应 success 标签类型', () => {
    expect(operationResultTagType('success')).toBe('success')
  })

  it('失败对应 error 标签类型', () => {
    expect(operationResultTagType('failed')).toBe('error')
  })

  it('部分成功对应 warning 标签类型', () => {
    expect(operationResultTagType('partial_success')).toBe('warning')
  })
})

describe('operationActorTagType', () => {
  it('用户主体对应 info 标签类型', () => {
    expect(operationActorTagType('user')).toBe('info')
  })

  it('系统主体对应 default 标签类型', () => {
    expect(operationActorTagType('system')).toBe('default')
  })

  it('AI 主体对应 warning 标签类型', () => {
    expect(operationActorTagType('ai')).toBe('warning')
  })

  it('定时任务主体对应 primary 标签类型', () => {
    expect(operationActorTagType('scheduled_task')).toBe('primary')
  })
})

describe('operationActionLabel', () => {
  it('未知动作回退为原始值', () => {
    expect(operationActionLabel('mystery_action')).toBe('mystery_action')
  })

  it('给定 facets 时解析已知动作的中文标签', () => {
    const facets: OperationLogFacets = {
      modules: [],
      actions: [{ value: 'collect_hotspots', label: '采集热点' }],
      results: [],
      actorTypes: [],
    }
    expect(operationActionLabel('collect_hotspots', facets)).toBe('采集热点')
  })
})

describe('operationModuleLabel', () => {
  it('未知模块回退为原始值', () => {
    expect(operationModuleLabel('mystery_module')).toBe('mystery_module')
  })

  it('给定 facets 时解析已知模块的中文标签', () => {
    const facets: OperationLogFacets = {
      modules: [{ value: 'materials', label: '素材' }],
      actions: [],
      results: [],
      actorTypes: [],
    }
    expect(operationModuleLabel('materials', facets)).toBe('素材')
  })
})

describe('safeStringify', () => {
  it('普通对象输出美化 JSON', () => {
    const obj = { name: 'test', tags: ['a', 'b'] }
    expect(safeStringify(obj)).toBe(JSON.stringify(obj, null, 2))
  })

  it('循环引用对象输出 [Circular] 且不抛异常', () => {
    const a: any = { name: 'self' }
    a.self = a

    let output = ''
    expect(() => {
      output = safeStringify(a)
    }).not.toThrow()
    expect(output).toContain('[Circular]')
  })
})
