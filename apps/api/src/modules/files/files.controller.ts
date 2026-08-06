import {
  BadRequestException,
  Controller,
  FileTypeValidator,
  MaxFileSizeValidator,
  ParseFilePipe,
  Post,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express'
import { FilesService, SavedUpload } from './files.service'

@Controller('uploads')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 100 * 1024 * 1024 }),
          new FileTypeValidator({ fileType: /(image|video)\// }),
        ],
      }),
    )
    file: Express.Multer.File,
  ): Promise<SavedUpload> {
    if (!file) throw new BadRequestException('file 不能为空')
    return this.filesService.saveFile(file)
  }

  @Post('batch')
  @UseInterceptors(FilesInterceptor('files', 10))
  async uploadBatch(
    @UploadedFiles(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 100 * 1024 * 1024 }),
          new FileTypeValidator({ fileType: /(image|video)\// }),
        ],
      }),
    )
    files: Express.Multer.File[],
  ): Promise<{ items: SavedUpload[] }> {
    if (!files || files.length === 0) {
      throw new BadRequestException('files 不能为空')
    }
    const items = await this.filesService.saveFiles(files)
    return { items }
  }
}
