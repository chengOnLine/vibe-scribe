import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator'
import { StyleStatus } from '@vibe-scribe/shared'

export class CreateStyleDto {
  @IsString()
  @IsNotEmpty({ message: '风格名称不能为空' })
  name!: string

  @IsOptional()
  @IsString()
  description?: string

  @IsString()
  @IsNotEmpty({ message: '提示词不能为空' })
  prompt!: string

  @IsOptional()
  @IsIn([StyleStatus.Draft, StyleStatus.Active, StyleStatus.Disabled])
  status?: StyleStatus
}
