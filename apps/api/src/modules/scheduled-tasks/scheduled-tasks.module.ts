import { Module } from '@nestjs/common'
import { HotspotsModule } from '../hotspots/hotspots.module'
import { HotspotsService } from '../hotspots/hotspots.service'
import { PrismaService } from '../../prisma/prisma.service'
import { OperationLogsModule } from '../operation-logs/operation-logs.module'
import { ScheduledTasksController } from './scheduled-tasks.controller'
import { ScheduledTasksService, TASKS } from './scheduled-tasks.service'
import { createTasks } from './tasks'

/**
 * 定时任务管理模块：任务注册表（TASKS factory）+ 调度 + 运行历史 + 管理 API。
 * ScheduleModule.forRoot() 已在 AppModule 注册（@Global，SchedulerRegistry 全局可用）。
 */
@Module({
  imports: [HotspotsModule, OperationLogsModule],
  controllers: [ScheduledTasksController],
  providers: [
    ScheduledTasksService,
    {
      provide: TASKS,
      inject: [PrismaService, HotspotsService],
      useFactory: createTasks,
    },
  ],
})
export class ScheduledTasksModule {}
