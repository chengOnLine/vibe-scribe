import { Module } from '@nestjs/common'
import { ModelsController } from './models.controller'
import { ModelsService } from './models.service'
import { OperationLogsModule } from '../operation-logs/operation-logs.module'

@Module({
  imports: [OperationLogsModule],
  controllers: [ModelsController],
  providers: [ModelsService],
  exports: [ModelsService],
})
export class ModelsModule {}
