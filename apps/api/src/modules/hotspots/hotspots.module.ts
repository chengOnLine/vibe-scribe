import { Module } from '@nestjs/common'
import { AIModule } from '../ai/ai.module'
import { OperationLogsModule } from '../operation-logs/operation-logs.module'
import { HotspotsController } from './hotspots.controller'
import { HotspotsService } from './hotspots.service'

@Module({
  imports: [AIModule, OperationLogsModule],
  controllers: [HotspotsController],
  providers: [HotspotsService],
  exports: [HotspotsService],
})
export class HotspotsModule {}
