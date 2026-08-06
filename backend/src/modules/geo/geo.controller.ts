import { Controller, Get, Query } from '@nestjs/common';
import { GeoService } from './geo.service';

@Controller('geo')
export class GeoController {
  constructor(private readonly geo: GeoService) {}

  @Get('resolve')
  async resolve(@Query('url') url?: string) {
    if (!url) return { url: null };
    const resolved = await this.geo.resolveRedirect(url);
    return { url: resolved };
  }
}
