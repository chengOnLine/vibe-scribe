import { Module } from '@nestjs/common'
import { AIModule } from '../ai/ai.module'
import { HotspotsModule } from '../hotspots/hotspots.module'
import { OperationLogsModule } from '../operation-logs/operation-logs.module'
import { DashboardController } from './dashboard.controller'
import { DashboardService } from './dashboard.service'

@Module({
  imports: [AIModule, HotspotsModule, OperationLogsModule],
  controllers: [DashboardController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
