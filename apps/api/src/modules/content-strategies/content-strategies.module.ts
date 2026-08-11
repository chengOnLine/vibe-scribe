import { Module } from '@nestjs/common'
import { ContentStrategiesController } from './content-strategies.controller'
import { ContentStrategiesService } from './content-strategies.service'
import { OperationLogsModule } from '../operation-logs/operation-logs.module'

@Module({
  imports: [OperationLogsModule],
  controllers: [ContentStrategiesController],
  providers: [ContentStrategiesService],
  exports: [ContentStrategiesService],
})
export class ContentStrategiesModule {}
