import { Module } from '@nestjs/common'
import { WorkbenchController } from './workbench.controller'
import { WorkbenchService } from './workbench.service'
import { AIModule } from '../ai/ai.module'

@Module({
  imports: [AIModule],
  controllers: [WorkbenchController],
  providers: [WorkbenchService],
  exports: [WorkbenchService],
})
export class WorkbenchModule {}
