import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  FileValidator,
  Get,
  Param,
  ParseFilePipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common'
import { FilesInterceptor } from '@nestjs/platform-express'
import { ArticlesService } from './articles.service'
import { CreateArticleDto } from './dto/create-article.dto'
import { UpdateArticleDto } from './dto/update-article.dto'
import { ArticleQueryDto } from './dto/article-query.dto'
import { CreateArticleGroupDto } from './dto/article-group.dto'
import { UpdateArticleGroupDto } from './dto/article-group.dto'
import { SetArticleGroupsDto } from './dto/article-group.dto'
import { BatchDeleteDto, BatchSetGroupsDto } from './dto/batch-article.dto'

/** md 文件校验：仅接受 .md/.markdown，≤5MB */
class MarkdownFileValidator extends FileValidator {
  constructor() {
    super({})
  }

  isValid(file?: Express.Multer.File): boolean {
    if (!file) return false
    const name = file.originalname.toLowerCase()
    if (!name.endsWith('.md') && !name.endsWith('.markdown')) return false
    return file.size <= 5 * 1024 * 1024
  }

  buildErrorMessage(file: Express.Multer.File): string {
    return `仅支持不超过 5MB 的 md 文件：${file?.originalname ?? ''}`
  }
}

@Controller('articles')
export class ArticlesController {
  constructor(private readonly service: ArticlesService) {}

  @Get()
  findPage(@Query() query: ArticleQueryDto) {
    return this.service.findPage(query)
  }

  @Post()
  create(@Body() dto: CreateArticleDto) {
    return this.service.create(dto)
  }

  @Get('groups')
  listGroups() {
    return this.service.listGroups()
  }

  @Post('groups')
  createGroup(@Body() dto: CreateArticleGroupDto) {
    return this.service.createGroup(dto)
  }

  @Patch('groups/:groupId')
  updateGroup(@Param('groupId') groupId: string, @Body() dto: UpdateArticleGroupDto) {
    return this.service.updateGroup(groupId, dto)
  }

  @Delete('groups/:groupId')
  deleteGroup(@Param('groupId') groupId: string) {
    return this.service.deleteGroup(groupId)
  }

  @Post(':id/groups')
  setArticleGroups(@Param('id') id: string, @Body() dto: SetArticleGroupsDto) {
    return this.service.setArticleGroups(id, dto)
  }

  @Post('batch-delete')
  batchDelete(@Body() dto: BatchDeleteDto) {
    return this.service.batchDelete(dto)
  }

  @Post('batch-set-groups')
  batchSetGroups(@Body() dto: BatchSetGroupsDto) {
    return this.service.batchSetGroups(dto)
  }

  @Post('import-md')
  @UseInterceptors(FilesInterceptor('files', 20))
  importMarkdown(
    @UploadedFiles(
      new ParseFilePipe({
        validators: [new MarkdownFileValidator()],
      }),
    )
    files: Express.Multer.File[],
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('files 不能为空')
    }
    return this.service.importMarkdownFiles(files)
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id)
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateArticleDto) {
    return this.service.update(id, dto)
  }

  @Post(':id/archive')
  archive(@Param('id') id: string) {
    return this.service.archive(id)
  }

  @Post(':id/restore')
  restore(@Param('id') id: string) {
    return this.service.restore(id)
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id)
  }
}
