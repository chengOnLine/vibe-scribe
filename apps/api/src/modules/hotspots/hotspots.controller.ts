import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common'
import { HotspotsService } from './hotspots.service'
import { HotspotQueryDto } from './dto/hotspot-query.dto'
import { ConvertHotspotsDto } from './dto/convert-hotspots.dto'
import { CiteHotspotsDto } from './dto/cite-hotspots.dto'
import { CollectHotspotsDto } from './dto/collect-hotspots.dto'

@Controller('hotspots')
export class HotspotsController {
  constructor(private readonly service: HotspotsService) {}

  @Get()
  findPage(@Query() query: HotspotQueryDto) {
    return this.service.findPage(query)
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id)
  }

  @Post('collect')
  collect(@Body() dto: CollectHotspotsDto) {
    return this.service.collect(dto ?? {})
  }

  @Post('cleanup')
  cleanup() {
    return this.service.cleanupContentless()
  }

  @Post(':id/enrich')
  enrich(@Param('id') id: string) {
    return this.service.enrichHotspot(id)
  }

  @Post('convert-to-materials')
  convert(@Body() dto: ConvertHotspotsDto) {
    return this.service.convertToMaterials(dto)
  }

  @Post('cite-to-workbench')
  cite(@Body() dto: CiteHotspotsDto) {
    return this.service.citeToWorkbench(dto)
  }
}
