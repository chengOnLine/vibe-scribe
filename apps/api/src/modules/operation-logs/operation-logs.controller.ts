import { Controller, Get, Param, Query } from '@nestjs/common'
import { OperationLogsService } from './operation-logs.service'
import { OperationLogQueryDto } from './dto/operation-log-query.dto'

@Controller('operation-logs')
export class OperationLogsController {
  constructor(private readonly service: OperationLogsService) {}

  @Get()
  list(@Query() query: OperationLogQueryDto) {
    return this.service.list(query)
  }

  @Get('facets')
  facets() {
    return this.service.facets()
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.service.detail(id)
  }
}
