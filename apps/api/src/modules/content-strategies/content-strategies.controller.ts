import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common'
import { CommonConfigStatus } from '@vibe-scribe/shared'
import { ContentStrategiesService } from './content-strategies.service'
import { CreateStrategyDto } from './dto/create-strategy.dto'
import { UpdateStrategyDto } from './dto/update-strategy.dto'
import { StrategyQueryDto } from './dto/strategy-query.dto'

@Controller('content-strategies')
export class ContentStrategiesController {
  constructor(private readonly service: ContentStrategiesService) {}

  @Get()
  findPage(@Query() query: StrategyQueryDto) {
    return this.service.findPage(query)
  }

  @Post()
  create(@Body() dto: CreateStrategyDto) {
    return this.service.create(dto)
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id)
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateStrategyDto) {
    return this.service.update(id, dto)
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id)
  }

  @Post(':id/enable')
  enable(@Param('id') id: string) {
    return this.service.setStatus(id, CommonConfigStatus.Active)
  }

  @Post(':id/disable')
  disable(@Param('id') id: string) {
    return this.service.setStatus(id, CommonConfigStatus.Disabled)
  }

  @Post(':id/set-current')
  setCurrent(@Param('id') id: string) {
    return this.service.setCurrent(id)
  }
}
