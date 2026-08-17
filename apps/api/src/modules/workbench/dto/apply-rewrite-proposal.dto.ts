import { ArrayUnique, IsArray, IsString, Length } from 'class-validator'

export class ApplyRewriteProposalDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  acceptedBlockIds!: string[]

  @IsString()
  @Length(64, 64)
  baseBodyHash!: string
}
