import { IsIn, IsNotEmpty, IsString } from 'class-validator'
import { PublishingPlatform } from '@vibe-scribe/shared'

export class PlatformStyleDto {
  @IsIn(Object.values(PublishingPlatform))
  platform!: PublishingPlatform

  @IsString()
  @IsNotEmpty()
  styleId!: string
}
