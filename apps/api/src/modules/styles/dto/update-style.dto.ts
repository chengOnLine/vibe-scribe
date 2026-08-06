import { IsIn, IsOptional, IsString } from 'class-validator'
import { StyleStatus } from '@vibe-scribe/shared'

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
}
