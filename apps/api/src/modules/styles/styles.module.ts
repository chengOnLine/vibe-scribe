import { Module } from '@nestjs/common'
import { StylesController } from './styles.controller'
import { StylesService } from './styles.service'
import { OperationLogsModule } from '../operation-logs/operation-logs.module'

@Module({
  imports: [OperationLogsModule],
  controllers: [StylesController],
  providers: [StylesService],
  exports: [StylesService],
})
export class StylesModule {}
