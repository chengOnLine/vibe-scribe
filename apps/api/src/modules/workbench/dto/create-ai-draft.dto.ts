import {
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator'

export class CreateAiDraftDto {
  @IsOptional()
  @IsString()
  recommendationId?: string

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  hotspotIds?: string[]

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  materialIds?: string[]

  @IsString()
  @IsNotEmpty()
  styleId!: string

  @IsString()
  @IsNotEmpty()
  modelId!: string

  @IsOptional()
  @IsString()
  instruction?: string
}
