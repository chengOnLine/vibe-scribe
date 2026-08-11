import { Module } from '@nestjs/common'
import { SourcesController } from './sources.controller'
import { SourcesService } from './sources.service'
import { OperationLogsModule } from '../operation-logs/operation-logs.module'

@Module({
  imports: [OperationLogsModule],
  controllers: [SourcesController],
  providers: [SourcesService],
  exports: [SourcesService],
})
export class SourcesModule {}
