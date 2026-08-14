import { BadRequestException } from '@nestjs/common'
import { OperationActorType } from '@vibe-scribe/shared'
import { HotspotsService } from '../../hotspots/hotspots.service'
import type { ScheduledTask, TaskRunResult } from '../task.interface'

/**
 * 热点热度刷新：周期性重新采集各信源，刷新仍在榜热点的 heatScore（跳过 AI 富化）。
 * - 匿名无法对任意文章单篇取最新 view_count（detail API 登录态限制、SSR viewCount 为 A/B 变体），
 *   唯一可靠途径是 recommend_all_feed 等流接口 → 走重新采集 + 补全分支升级 heatScore
 * - 仍在榜/在流的文章自然拿到最新热度；已掉出榜单的保留上次分数（热度雷达语义下本就该降权）
 */
export class HeatRefreshTask implements ScheduledTask {
  readonly key = 'heat.refresh'
  readonly name = '热点热度刷新'
  readonly description = '重新采集各信源，刷新仍在榜热点的热度分'
  readonly defaultSchedule = '0 */6 * * *'
  readonly enabledByDefault = true
  readonly paramsMeta = [
    { key: 'sourceIds', label: '信源', type: 'multiSource' as const },
  ]

  constructor(private readonly hotspots: HotspotsService) {}

  normalizeParams(params: unknown): Record<string, unknown> {
    const raw =
      params && typeof params === 'object'
        ? (params as Record<string, unknown>).sourceIds
        : undefined
    const sourceIds = raw ?? []
    if (!Array.isArray(sourceIds) || sourceIds.some((id) => typeof id !== 'string')) {
      throw new BadRequestException('信源必须是字符串数组')
    }
    return { sourceIds }
  }

  async run(params = this.normalizeParams(null)): Promise<TaskRunResult> {
    const sourceIds = params.sourceIds as string[]
    const result = await this.hotspots.collect(
      { sourceIds },
      { skipEnrich: true, actorType: OperationActorType.ScheduledTask },
    )
    const failedCount = result.failedSources?.length ?? 0
    return {
      ok: true,
      outcome: result.outcome,
      detail:
        `采集新增 ${result.collectedCount} 条，已存在 ${result.skippedCount} 条（热度已刷新）` +
        (failedCount ? `，${failedCount} 个信源失败` : ''),
      params: { sourceIds },
    }
  }
}
