import { IsOptional, IsString, Length } from 'class-validator'

export class CreateRewriteProposalDto {
  @IsString()
  @Length(1, 4000)
  instruction!: string

  @IsOptional()
  @IsString()
  modelId?: string

  @IsString()
  @Length(64, 64)
  baseBodyHash!: string
}
