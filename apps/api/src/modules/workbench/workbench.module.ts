import { Module } from '@nestjs/common'
import { WorkbenchController } from './workbench.controller'
import { WorkbenchService } from './workbench.service'
import { AIModule } from '../ai/ai.module'
import { OperationLogsModule } from '../operation-logs/operation-logs.module'

@Module({
  imports: [AIModule, OperationLogsModule],
  controllers: [WorkbenchController],
  providers: [WorkbenchService],
  exports: [WorkbenchService],
})
export class WorkbenchModule {}
