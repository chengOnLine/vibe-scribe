import { BadRequestException } from '@nestjs/common'
import { OperationActorType } from '@vibe-scribe/shared'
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

  constructor(private readonly hotspots: HotspotsService) {}

  normalizeParams(params: unknown): Record<string, unknown> {
    const stored =
      params && typeof params === 'object'
        ? (params as Record<string, unknown>)
        : {}
    if (
      stored.sourceIds !== undefined &&
      (!Array.isArray(stored.sourceIds) ||
        stored.sourceIds.some((id) => typeof id !== 'string'))
    ) {
      throw new BadRequestException('信源必须是字符串数组')
    }
    if (stored.keyword !== undefined && typeof stored.keyword !== 'string') {
      throw new BadRequestException('关键词必须是字符串')
    }
    if (stored.skipEnrich !== undefined && typeof stored.skipEnrich !== 'boolean') {
      throw new BadRequestException('跳过 AI 富化必须是布尔值')
    }
    const normalized: HotspotCollectParams = {
      sourceIds: (stored.sourceIds as string[] | undefined) ?? [],
      keyword: (stored.keyword as string | undefined)?.trim() || undefined,
      skipEnrich: (stored.skipEnrich as boolean | undefined) ?? false,
    }
    return normalized as Record<string, unknown>
  }

  async run(params = this.normalizeParams(null)): Promise<TaskRunResult> {
    const actual = params as HotspotCollectParams
    const result = await this.hotspots.collect(
      { sourceIds: actual.sourceIds, keyword: actual.keyword },
      { skipEnrich: actual.skipEnrich, actorType: OperationActorType.ScheduledTask },
    )
    const failedCount = result.failedSources?.length ?? 0
    return {
      ok: true,
      outcome: result.outcome,
      detail:
        `采集新增 ${result.collectedCount} 条，已存在 ${result.skippedCount} 条重复` +
        (failedCount ? `，${failedCount} 个信源失败` : ''),
      params: { ...actual, sourceIds: actual.sourceIds ?? [] },
    }
  }
}
