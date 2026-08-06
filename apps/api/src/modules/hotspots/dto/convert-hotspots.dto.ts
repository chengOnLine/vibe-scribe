import { ArrayUnique, IsArray, IsString } from 'class-validator'

export class ConvertHotspotsDto {
  @IsArray()
  @IsString({ each: true })
  @ArrayUnique()
  hotspotIds!: string[]
}
