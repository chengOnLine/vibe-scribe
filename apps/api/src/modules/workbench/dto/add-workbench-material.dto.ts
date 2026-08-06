import { ArrayUnique, IsArray, IsString } from 'class-validator'

export class AddWorkbenchMaterialDto {
  @IsArray()
  @IsString({ each: true })
  @ArrayUnique()
  materialIds!: string[]
}
