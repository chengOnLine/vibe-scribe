import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ScheduledTasksService } from './scheduled-tasks.service'
import { ScheduledTaskRunQueryDto } from './dto/scheduled-task-run-query.dto'
import { UpdateTaskConfigDto } from './dto/update-task-config.dto'

/** 定时任务管理 API：列表 / 运行历史 / 立即执行 / 配置读写 */
@Controller('scheduled-tasks')
export class ScheduledTasksController {
  constructor(private readonly service: ScheduledTasksService) {}

  @Get()
  list() {
    return this.service.listTasks()
  }

  @Get('runs')
  runs(@Query() query: ScheduledTaskRunQueryDto) {
    return this.service.recentRuns(query.taskKey, query.limit)
  }

  @Get(':key/config')
  getConfig(@Param('key') key: string) {
    return this.service.getConfig(key)
  }

  @Put(':key/config')
  updateConfig(@Param('key') key: string, @Body() dto: UpdateTaskConfigDto) {
    return this.service.updateConfig(key, dto)
  }

  @Post(':key/run')
  runNow(@Param('key') key: string) {
    return this.service.runTask(key)
  }
}
