import { Body, Controller, Get, Param, Post } from '@nestjs/common'
import { DashboardService } from './dashboard.service'
import { RefreshRecommendationsDto } from './dto/refresh-recommendations.dto'

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get()
  summary() {
    return this.service.summary()
  }

  @Post('recommendations/refresh')
  refresh(@Body() dto: RefreshRecommendationsDto) {
    return this.service.refreshRecommendations(dto ?? {})
  }

  @Post('recommendations/:recommendationId/start-writing')
  startWriting(@Param('recommendationId') recommendationId: string) {
    return this.service.startWriting(recommendationId)
  }
}
