import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator'
import { PublishingPlatform, StyleStatus } from '@vibe-scribe/shared'

export class UpdateStyleDto {
  @IsOptional()
  @IsString()
  name?: string

  @IsOptional()
  @IsString()
  description?: string

  @IsOptional()
  @IsString()
  prompt?: string

  @IsOptional()
  @IsIn([StyleStatus.Draft, StyleStatus.Active, StyleStatus.Disabled, StyleStatus.Archived])
  status?: StyleStatus

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsIn(Object.values(PublishingPlatform), { each: true })
  applicablePlatforms?: PublishingPlatform[]
}
