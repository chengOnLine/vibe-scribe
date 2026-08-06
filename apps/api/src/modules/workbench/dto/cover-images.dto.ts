import { IsArray, IsString } from 'class-validator'

export class UpdateCoverImagesDto {
  /** 最多 6 张图片文件 ID */
  @IsArray()
  @IsString({ each: true })
  mediaFileIds!: string[]
}
