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
import { StyleStatus } from '@vibe-scribe/shared'
import { StylesService } from './styles.service'
import { CreateStyleDto } from './dto/create-style.dto'
import { UpdateStyleDto } from './dto/update-style.dto'
import { StyleQueryDto } from './dto/style-query.dto'

@Controller('styles')
export class StylesController {
  constructor(private readonly service: StylesService) {}

  @Get()
  findPage(@Query() query: StyleQueryDto) {
    return this.service.findPage(query)
  }

  @Post()
  create(@Body() dto: CreateStyleDto) {
    return this.service.create(dto)
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id)
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateStyleDto) {
    return this.service.update(id, dto)
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id)
  }

  @Post(':id/enable')
  enable(@Param('id') id: string) {
    return this.service.setStatus(id, StyleStatus.Active)
  }

  @Post(':id/disable')
  disable(@Param('id') id: string) {
    return this.service.setStatus(id, StyleStatus.Disabled)
  }

  @Post(':id/archive')
  archive(@Param('id') id: string) {
    return this.service.setStatus(id, StyleStatus.Archived)
  }
}
