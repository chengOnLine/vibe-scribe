import { IsNotEmpty, IsString } from 'class-validator'

export class SummarizeMaterialDto {
  @IsString()
  @IsNotEmpty({ message: '素材 ID 不能为空' })
  materialId!: string
}
