import { BadRequestException, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { randomUUID } from 'crypto'
import { mkdir, writeFile } from 'fs/promises'
import { extname, join } from 'path'
import { MediaKind } from '@vibe-scribe/shared'
import { PrismaService } from '../../prisma/prisma.service'

export interface SavedUpload {
  id: string
  kind: MediaKind
  name: string
  mimeType: string | null
  size: number
  url: string
  thumbnailUrl: string | null
  filename: string
}

@Injectable()
export class FilesService {
  private readonly storageDir: string
  private readonly baseUrl: string

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.storageDir = config.get<string>(
      'STORAGE_DIR',
      join(process.cwd(), 'storage', 'uploads'),
    )
    this.baseUrl = config.get<string>('UPLOADS_BASE_URL', '/uploads')
  }

  /** 根据 MIME 识别媒体类型 */
  detectKind(mimeType: string): MediaKind {
    if (mimeType.startsWith('image/')) return MediaKind.Image
    if (mimeType.startsWith('video/')) return MediaKind.Video
    throw new BadRequestException({
      message: '仅支持图片或视频文件',
      field: 'file',
    })
  }

  /** 计算存储相对路径：YYYY/MM/{uuid}{ext} */
  private relativePath(kind: MediaKind, originalName: string): string {
    const now = new Date()
    const ym = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`
    const ext = extname(originalName).toLowerCase() || (kind === MediaKind.Image ? '.png' : '.mp4')
    return join(ym, `${randomUUID()}${ext}`)
  }

  /** 保存单个上传文件并落库 MediaFile（materialId 可为空，待媒体包创建时关联） */
  async saveFile(
    file: Express.Multer.File,
  ): Promise<SavedUpload> {
    const kind = this.detectKind(file.mimetype)
    const relPath = this.relativePath(kind, file.originalname)
    const absDir = join(this.storageDir, relPath.slice(0, relPath.lastIndexOf('/')))
    const absPath = join(this.storageDir, relPath)

    await mkdir(absDir, { recursive: true })
    await writeFile(absPath, file.buffer)

    const record = await this.prisma.mediaFile.create({
      data: {
        kind,
        name: file.originalname,
        mimeType: file.mimetype,
        size: BigInt(file.size),
        url: `${this.baseUrl}/${relPath.replace(/\\/g, '/')}`,
      },
    })

    return {
      id: record.id,
      kind: record.kind,
      name: record.name,
      mimeType: record.mimeType,
      size: Number(record.size ?? 0),
      url: record.url,
      thumbnailUrl: record.thumbnailUrl,
      filename: record.name,
    }
  }

  /** 批量保存 */
  async saveFiles(files: Express.Multer.File[]): Promise<SavedUpload[]> {
    return Promise.all(files.map((f) => this.saveFile(f)))
  }
}
