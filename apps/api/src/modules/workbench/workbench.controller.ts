import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common'
import { WorkbenchService } from './workbench.service'
import { SaveWorkbenchDto } from './dto/save-workbench.dto'
import { AddWorkbenchMaterialDto } from './dto/add-workbench-material.dto'
import { UpdateCoverImagesDto } from './dto/cover-images.dto'
import { GenerateDraftDto } from './dto/generate-draft.dto'

@Controller('workbench/articles')
export class WorkbenchController {
  constructor(private readonly service: WorkbenchService) {}

  @Post()
  create(@Body() dto: { title?: string; summary?: string }) {
    return this.service.createArticle(dto ?? {})
  }

  @Get(':articleId')
  get(@Param('articleId') articleId: string) {
    return this.service.getArticle(articleId)
  }

  @Patch(':articleId')
  save(@Param('articleId') articleId: string, @Body() dto: SaveWorkbenchDto) {
    return this.service.save(articleId, dto)
  }

  @Post(':articleId/save-draft')
  saveDraft(@Param('articleId') articleId: string, @Body() dto: SaveWorkbenchDto) {
    return this.service.saveDraft(articleId, dto)
  }

  @Post(':articleId/complete')
  complete(@Param('articleId') articleId: string, @Body() dto: SaveWorkbenchDto) {
    return this.service.complete(articleId, dto)
  }

  @Post(':articleId/materials')
  addMaterials(
    @Param('articleId') articleId: string,
    @Body() dto: AddWorkbenchMaterialDto,
  ) {
    return this.service.addMaterials(articleId, dto)
  }

  @Delete(':articleId/materials/:materialId')
  removeMaterial(
    @Param('articleId') articleId: string,
    @Param('materialId') materialId: string,
  ) {
    return this.service.removeMaterial(articleId, materialId)
  }

  @Put(':articleId/cover-images')
  setCoverImages(
    @Param('articleId') articleId: string,
    @Body() dto: UpdateCoverImagesDto,
  ) {
    return this.service.setCoverImages(articleId, dto)
  }

  @Post(':articleId/generate')
  generate(
    @Param('articleId') articleId: string,
    @Body() dto: GenerateDraftDto,
  ) {
    return this.service.generateDraft(articleId, dto)
  }
}
