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

  constructor(private readonly hotspots: HotspotsService) {}

  async run(): Promise<TaskRunResult> {
    const result = await this.hotspots.collect(
      {},
      { skipEnrich: true, actorType: OperationActorType.ScheduledTask },
    )
    return {
      ok: true,
      detail: `采集新增 ${result.collectedCount} 条，已存在 ${result.skippedCount} 条（热度已刷新）`,
    }
  }
}
