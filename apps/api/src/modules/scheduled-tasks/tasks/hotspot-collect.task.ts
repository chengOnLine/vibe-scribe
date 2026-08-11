import { OperationActorType } from '@vibe-scribe/shared'
import { PrismaService } from '../../../prisma/prisma.service'
import { HotspotsService } from '../../hotspots/hotspots.service'
import type { ScheduledTask, TaskRunResult } from '../task.interface'

/** 定时采集任务的参数（对应 ScheduledTaskConfig.params JSON） */
export interface HotspotCollectParams {
  sourceIds?: string[]
  keyword?: string
  skipEnrich?: boolean
}

/**
 * 定时采集热点：按 DB 配置的信源/关键词定时调 hotspots.collect 入库。
 * - 参数可配置（信源选择 / 关键词过滤 / 跳过 AI 富化），写入 ScheduledTaskConfig.params
 * - 运行结果记录本次实际参数，便于在运行历史审计
 * - 默认 0 2 * * *（每日 2 点），env TASK_HOTSPOT_COLLECT_CRON 可覆盖
 */
export class HotspotCollectTask implements ScheduledTask {
  readonly key = 'hotspot.collect'
  readonly name = '定时采集热点'
  readonly description = '按配置的信源与关键词定时采集热点入库（可跳过 AI 富化）'
  readonly defaultSchedule = '0 2 * * *'
  readonly enabledByDefault = true
  readonly paramsMeta = [
    { key: 'sourceIds', label: '信源', type: 'multiSource' as const },
    { key: 'keyword', label: '关键词过滤', type: 'text' as const },
    { key: 'skipEnrich', label: '跳过 AI 富化', type: 'boolean' as const },
  ]

  constructor(
    private readonly prisma: PrismaService,
    private readonly hotspots: HotspotsService,
  ) {}

  async run(): Promise<TaskRunResult> {
    const config = await this.prisma.scheduledTaskConfig.findUnique({
      where: { taskKey: this.key },
    })
    const stored = (config?.params ?? {}) as HotspotCollectParams
    const params: HotspotCollectParams = {
      sourceIds: stored.sourceIds ?? [],
      keyword: stored.keyword?.trim() || undefined,
      skipEnrich: stored.skipEnrich ?? false,
    }

    const result = await this.hotspots.collect(
      { sourceIds: params.sourceIds, keyword: params.keyword },
      { skipEnrich: params.skipEnrich, actorType: OperationActorType.ScheduledTask },
    )
    return {
      ok: true,
      detail: `采集新增 ${result.collectedCount} 条，已存在 ${result.skippedCount} 条重复`,
      params: { ...params, sourceIds: params.sourceIds ?? [] },
    }
  }
}
