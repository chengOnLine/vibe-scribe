import { Body, Controller, Post } from '@nestjs/common'
import { AIService } from './ai.service'
import { SummarizeMaterialDto } from './dto/summarize-material.dto'
import { RecommendOpportunitiesDto } from './dto/recommend-opportunities.dto'

@Controller('ai')
export class AIController {
  constructor(private readonly service: AIService) {}

  /** 素材摘要：按 summarize 用途路由模型，写回 aiSummary */
  @Post('summarize-material')
  summarizeMaterial(@Body() dto: SummarizeMaterialDto) {
    return this.service.summarizeMaterial(dto.materialId)
  }

  /** 创作角度推荐：按 recommend_opportunities 用途路由模型 */
  @Post('recommend-opportunities')
  async recommend(@Body() dto: RecommendOpportunitiesDto) {
    const items = await this.service.recommendOpportunitiesForDashboard({
      strategyId: dto.strategyId,
      limit: dto.limit,
    })
    return { items }
  }
}
