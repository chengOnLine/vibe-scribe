import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsString,
  IsOptional,
  ValidateIf,
} from 'class-validator'
import { PublishingPlatform, StyleStatus } from '@vibe-scribe/shared'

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

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsIn(Object.values(PublishingPlatform), { each: true })
  applicablePlatforms?: PublishingPlatform[]
}
