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
import { ArticlesService } from './articles.service'
import { CreateArticleDto } from './dto/create-article.dto'
import { UpdateArticleDto } from './dto/update-article.dto'
import { ArticleQueryDto } from './dto/article-query.dto'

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
