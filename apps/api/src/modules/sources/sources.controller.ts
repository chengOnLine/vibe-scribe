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
import { SourcesService } from './sources.service'
import { CreateSourceDto } from './dto/create-source.dto'
import { UpdateSourceDto } from './dto/update-source.dto'
import { SourceQueryDto } from './dto/source-query.dto'

@Controller('sources')
export class SourcesController {
  constructor(private readonly service: SourcesService) {}

  @Get()
  findPage(@Query() query: SourceQueryDto) {
    return this.service.findPage(query)
  }

  @Post()
  create(@Body() dto: CreateSourceDto) {
    return this.service.create(dto)
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id)
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateSourceDto) {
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
}
