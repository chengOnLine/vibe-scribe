import type { PrismaService } from '../../../prisma/prisma.service'
import type { HotspotsService } from '../../hotspots/hotspots.service'
import type { ScheduledTask } from '../task.interface'
import { HeatRefreshTask } from './heat-refresh.task'
import { HotspotCollectTask } from './hotspot-collect.task'
import { HotspotRetentionTask } from './hotspot-retention.task'

/**
 * 任务注册表（仿 collectors/index.ts 模式）。
 * 新增任务：实现 ScheduledTask 后在下方登记一行，即可自动接入调度、管理 API 与运行历史。
 */
export function createTasks(
  prisma: PrismaService,
  hotspots: HotspotsService,
): ScheduledTask[] {
  return [
    new HotspotRetentionTask(prisma),
    new HeatRefreshTask(hotspots),
    new HotspotCollectTask(prisma, hotspots),
  ]
}
