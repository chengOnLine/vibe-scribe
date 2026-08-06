import { Module } from '@nestjs/common'
import { ContentStrategiesController } from './content-strategies.controller'
import { ContentStrategiesService } from './content-strategies.service'

@Module({
  controllers: [ContentStrategiesController],
  providers: [ContentStrategiesService],
  exports: [ContentStrategiesService],
})
export class ContentStrategiesModule {}
