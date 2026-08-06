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
import { ModelsService } from './models.service'
import { CreateModelDto } from './dto/create-model.dto'
import { UpdateModelDto } from './dto/update-model.dto'
import { ModelQueryDto } from './dto/model-query.dto'

@Controller('models')
export class ModelsController {
  constructor(private readonly service: ModelsService) {}

  @Get()
  findPage(@Query() query: ModelQueryDto) {
    return this.service.findPage(query)
  }

  @Post()
  create(@Body() dto: CreateModelDto) {
    return this.service.create(dto)
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id)
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateModelDto) {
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

  @Post(':id/test')
  test(@Param('id') id: string) {
    return this.service.testConnection(id)
  }
}
