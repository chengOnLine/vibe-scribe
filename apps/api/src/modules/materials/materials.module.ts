import { Module } from '@nestjs/common'
import { MaterialsController } from './materials.controller'
import { MaterialsService } from './materials.service'
import { OperationLogsModule } from '../operation-logs/operation-logs.module'

@Module({
  imports: [OperationLogsModule],
  controllers: [MaterialsController],
  providers: [MaterialsService],
  exports: [MaterialsService],
})
export class MaterialsModule {}
