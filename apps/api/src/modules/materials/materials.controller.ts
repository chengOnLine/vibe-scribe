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
import { MaterialsService } from './materials.service'
import { CreateArticleMaterialDto } from './dto/create-article-material.dto'
import { CreateMediaPackDto } from './dto/create-media-pack.dto'
import { UpdateMaterialDto } from './dto/update-material.dto'
import { MaterialQueryDto } from './dto/material-query.dto'
import { CiteMaterialDto } from './dto/cite-material.dto'

@Controller('materials')
export class MaterialsController {
  constructor(private readonly service: MaterialsService) {}

  @Get()
  findPage(@Query() query: MaterialQueryDto) {
    return this.service.findPage(query)
  }

  @Post('articles')
  createArticle(@Body() dto: CreateArticleMaterialDto) {
    return this.service.createArticleMaterial(dto)
  }

  @Post('media-packs')
  createMediaPack(@Body() dto: CreateMediaPackDto) {
    return this.service.createMediaPack(dto)
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id)
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateMaterialDto) {
    return this.service.update(id, dto)
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id)
  }

  @Post(':id/cite-to-workbench')
  cite(@Param('id') id: string, @Body() dto: CiteMaterialDto) {
    return this.service.citeToWorkbench(id, dto)
  }
}
