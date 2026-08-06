import { Module } from '@nestjs/common'
import { HotspotsController } from './hotspots.controller'
import { HotspotsService } from './hotspots.service'

@Module({
  controllers: [HotspotsController],
  providers: [HotspotsService],
  exports: [HotspotsService],
})
export class HotspotsModule {}
