import { Controller, Get, Header, Res } from '@nestjs/common';
import type { Response } from 'express';
import { EmbedService } from '../widget/embed.service';
import { buildLoaderScript } from './widget-loader.script';

// Served OUTSIDE the /api prefix (see main.ts exclude list). Fetched cross-origin
// by customer sites, so it is publicly cacheable.
@Controller('widget.js')
export class WidgetLoaderController {
  constructor(private readonly embed: EmbedService) {}

  @Get()
  @Header('Content-Type', 'application/javascript; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=3600')
  get(@Res() res: Response): void {
    res.send(buildLoaderScript(this.embed.getPublicAppUrl()));
  }
}