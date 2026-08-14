/** 定时任务一次运行的结果 */
export interface TaskRunResult {
  ok: boolean
  /** 运行历史仍记 success；部分成功用于操作日志结果与详情 */
  outcome?: 'success' | 'partial_success'
  /** 人类可读的结果描述（写入运行历史 detail） */
  detail: string
  /** 本次运行实际使用的参数（写入运行历史 params，供审计展示） */
  params?: Record<string, unknown>
}

/** 可配置参数的元信息（驱动前端通用配置表单） */
export interface TaskParamMeta {
  /** 参数键（写入 ScheduledTaskConfig.params[key]） */
  key: string
  /** 表单标签 */
  label: string
  /** 控件类型：信源多选 / 文本 / 开关 / 数值 */
  type: 'multiSource' | 'text' | 'boolean' | 'number'
  min?: number
  max?: number
}

/**
 * 定时任务接口：注册到 scheduled-tasks 模块后自动接入调度、管理 API 与运行历史。
 * 新增任务只需实现本接口并在 tasks/index.ts 注册一行。
 */
export interface ScheduledTask {
  /** 唯一标识（转大写下划线后用于 env 覆盖），如 'hotspot.retention' */
  readonly key: string
  /** 展示名，如 '热点过期清理' */
  readonly name: string
  /** 任务说明 */
  readonly description: string
  /** 默认 cron 表达式（env TASK_<KEY>_CRON 可覆盖） */
  readonly defaultSchedule: string
  /** 默认启用（env TASK_<KEY>_ENABLED=false 可关闭） */
  readonly enabledByDefault: boolean
  /** 可配置参数元信息；缺省则前端不展示配置弹窗（仍可配置 cron/开关） */
  readonly paramsMeta?: TaskParamMeta[]
  /** 将持久化/请求参数校验并归一化为本次实际参数 */
  normalizeParams(params: unknown): Record<string, unknown>
  run(params: Record<string, unknown>): Promise<TaskRunResult>
}
