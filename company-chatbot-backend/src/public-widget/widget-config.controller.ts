import { Controller, Get, Header, NotFoundException, Query } from '@nestjs/common';
import { EmbedService } from '../widget/embed.service';
import { defaultWidgetConfig } from '../database/schemas/config-types';

// Fetched cross-origin by widget.js on the customer's site. CORS (incl. OPTIONS
// preflight) is handled globally by the path-branching CORS middleware.
@Controller('public/widget-config')
export class WidgetConfigController {
  constructor(private readonly embed: EmbedService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=60')
  async get(@Query('embedKey') embedKey = '') {
    const company = await this.embed.resolveCompanyByEmbedKey(embedKey);
    if (!company) {
      throw new NotFoundException('Widget not found');
    }
    const wc = company.widgetConfig;
    return {
      enabled: wc?.enabled ?? defaultWidgetConfig.enabled,
      primaryColor: wc?.primaryColor ?? defaultWidgetConfig.primaryColor,
      position: wc?.position ?? defaultWidgetConfig.position,
      botName: wc?.botName ?? defaultWidgetConfig.botName,
      launcherIcon: wc?.launcherIcon ?? defaultWidgetConfig.launcherIcon,
      avatarUrl: wc?.avatarUrl ?? defaultWidgetConfig.avatarUrl,
      borderRadius: wc?.borderRadius ?? defaultWidgetConfig.borderRadius,
      panelWidth: wc?.panelWidth ?? defaultWidgetConfig.panelWidth,
      panelHeight: wc?.panelHeight ?? defaultWidgetConfig.panelHeight,
    };
  }
}