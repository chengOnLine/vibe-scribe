import { http } from './http'

/** 一次任务运行的状态（success/failed 落库；skipped 仅出现在立即执行的返回视图） */
export type TaskRunStatus = 'success' | 'failed' | 'skipped'

/** 可配置参数的元信息（驱动配置弹窗控件渲染） */
export interface TaskParamMeta {
  key: string
  label: string
  type: 'multiSource' | 'text' | 'boolean' | 'number'
  min?: number
  max?: number
}

/** 一次运行的管理视图（列表 lastRun / 运行历史 / 立即执行返回通用） */
export interface TaskRunView {
  /** 运行历史记录 id（列表 lastRun 与立即执行返回无此字段） */
  id?: string
  runId?: string
  taskKey: string
  taskName: string
  status: TaskRunStatus
  detail?: string | null
  errorMessage?: string | null
  /** 本次运行实际使用的参数（定时采集任务会落库） */
  params?: Record<string, unknown> | null
  startedAt: string
  finishedAt?: string | null
}

/** 定时任务列表项（GET /scheduled-tasks） */
export interface ScheduledTaskView {
  key: string
  name: string
  description: string
  /** 生效的 cron 表达式（DB 配置 > env 覆盖 > 默认值） */
  schedule: string
  enabled: boolean
  /** 是否有 DB 配置行（默认值与已配置的区分） */
  configured: boolean
  /** 是否带可配置参数（前端据此显示配置弹窗） */
  configurable: boolean
  /** 参数元信息 */
  paramsMeta: TaskParamMeta[]
  /** 当前存储的参数（null = 未配置） */
  params: Record<string, unknown> | null
  lastRun: TaskRunView | null
}

/** 任务的生效配置视图（GET/PUT /scheduled-tasks/:key/config） */
export interface ScheduledTaskConfigView {
  schedule: string
  enabled: boolean
  configured: boolean
  params: Record<string, unknown> | null
}

/** 更新配置载荷（缺省字段保留原值） */
export interface UpdateTaskConfigPayload {
  cron?: string
  enabled?: boolean
  params?: Record<string, unknown>
}

export const scheduledTaskApi = {
  /** 任务列表（含当前 cron、开关与最近一次运行） */
  list: () => http.get<ScheduledTaskView[]>('/scheduled-tasks'),
  /** 最近运行历史（可按 taskKey 过滤；limit 默认 20，后端封顶 100） */
  runs: (params?: { taskKey?: string; limit?: number }) =>
    http.get<TaskRunView[]>('/scheduled-tasks/runs', { params }),
  /** 立即执行；可能触发完整采集，放宽超时到 2 分钟 */
  runNow: (key: string) =>
    http.post<TaskRunView>(
      `/scheduled-tasks/${encodeURIComponent(key)}/run`,
      undefined,
      { timeout: 120000 },
    ),
  /** 查询任务生效配置 */
  getConfig: (key: string) =>
    http.get<ScheduledTaskConfigView>(
      `/scheduled-tasks/${encodeURIComponent(key)}/config`,
    ),
  /** 更新任务配置（cron/开关/参数），改动即时生效 */
  updateConfig: (key: string, payload: UpdateTaskConfigPayload) =>
    http.put<ScheduledTaskConfigView>(
      `/scheduled-tasks/${encodeURIComponent(key)}/config`,
      payload,
    ),
}
