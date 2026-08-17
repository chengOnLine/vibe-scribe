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
import { CreateAiDraftDto } from './dto/create-ai-draft.dto'
import { CreateRewriteProposalDto } from './dto/create-rewrite-proposal.dto'
import { ApplyRewriteProposalDto } from './dto/apply-rewrite-proposal.dto'

@Controller('workbench/articles')
export class WorkbenchController {
  constructor(private readonly service: WorkbenchService) {}

  @Post()
  create(@Body() dto: { title?: string; summary?: string }) {
    return this.service.createArticle(dto ?? {})
  }

  @Post('ai-draft')
  createAiDraft(@Body() dto: CreateAiDraftDto) {
    return this.service.createAiDraft(dto)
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

  @Get(':articleId/assistant')
  getAssistant(@Param('articleId') articleId: string) {
    return this.service.getAssistantState(articleId)
  }

  @Post(':articleId/rewrite-proposals')
  createRewriteProposal(
    @Param('articleId') articleId: string,
    @Body() dto: CreateRewriteProposalDto,
  ) {
    return this.service.createRewriteProposal(articleId, dto)
  }

  @Get(':articleId/rewrite-proposals/:proposalId')
  getRewriteProposal(
    @Param('articleId') articleId: string,
    @Param('proposalId') proposalId: string,
  ) {
    return this.service.getRewriteProposal(articleId, proposalId)
  }

  @Post(':articleId/rewrite-proposals/:proposalId/apply')
  applyRewriteProposal(
    @Param('articleId') articleId: string,
    @Param('proposalId') proposalId: string,
    @Body() dto: ApplyRewriteProposalDto,
  ) {
    return this.service.applyRewriteProposal(articleId, proposalId, dto)
  }

  @Post(':articleId/rewrite-proposals/:proposalId/reject')
  rejectRewriteProposal(
    @Param('articleId') articleId: string,
    @Param('proposalId') proposalId: string,
  ) {
    return this.service.rejectRewriteProposal(articleId, proposalId)
  }
}
