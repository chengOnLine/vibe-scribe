import { BadRequestException } from '@nestjs/common'
import { PrismaService } from '../../../prisma/prisma.service'
import type { ScheduledTask, TaskRunResult } from '../task.interface'

/**
 * 热点过期清理：删除超过保留期（env HOTSPOT_RETENTION_DAYS，默认 30 天）且未被素材引用的热点。
 * - 保留期为纯时间（createdAt 距今超过 N 天），可预期、无歧义
 * - 被素材引用的热点跳过：外键 onDelete:SetNull，素材内容转素材时已拷贝，删除不丢素材，
 *   但保留关联避免断开「素材 ↔ 热点」溯源
 */
export class HotspotRetentionTask implements ScheduledTask {
  readonly key = 'hotspot.retention'
  readonly name = '热点过期清理'
  readonly description = '删除超过保留期（默认 30 天）且未被素材引用的热点'
  readonly defaultSchedule = '0 3 * * *'
  readonly enabledByDefault = true
  readonly paramsMeta = [
    {
      key: 'retentionDays',
      label: '保留天数',
      type: 'number' as const,
      min: 1,
      max: 3650,
    },
  ]

  constructor(private readonly prisma: PrismaService) {}

  normalizeParams(params: unknown): Record<string, unknown> {
    const raw =
      params && typeof params === 'object'
        ? (params as Record<string, unknown>).retentionDays
        : undefined
    const retentionDays = Number(raw ?? process.env.HOTSPOT_RETENTION_DAYS ?? 30)
    if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
      throw new BadRequestException('保留天数必须是 1–3650 的整数')
    }
    return { retentionDays }
  }

  async run(params = this.normalizeParams(null)): Promise<TaskRunResult> {
    const retentionDays = params.retentionDays as number
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000)

    const referenced = await this.prisma.material.findMany({
      where: { hotspotId: { not: null } },
      select: { hotspotId: true },
    })
    const referencedIds = Array.from(
      new Set(
        referenced.map((m) => m.hotspotId).filter((id): id is string => Boolean(id)),
      ),
    )

    const result = await this.prisma.hotspot.deleteMany({
      where: {
        createdAt: { lt: cutoff },
        ...(referencedIds.length ? { id: { notIn: referencedIds } } : {}),
      },
    })

    return {
      ok: true,
      detail: `删除 ${result.count} 个过期热点（保留期 ${retentionDays} 天，跳过 ${referencedIds.length} 个被引用）`,
      params: { retentionDays },
    }
  }
}
