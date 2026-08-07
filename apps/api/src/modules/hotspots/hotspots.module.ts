import { Module } from '@nestjs/common'
import { AIModule } from '../ai/ai.module'
import { HotspotsController } from './hotspots.controller'
import { HotspotsService } from './hotspots.service'

@Module({
  imports: [AIModule],
  controllers: [HotspotsController],
  providers: [HotspotsService],
  exports: [HotspotsService],
})
export class HotspotsModule {}
