import { Controller, Get, Header, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { EmbedService } from '../widget/embed.service';
import { defaultWidgetConfig } from '../database/schemas/config-types';

// Served OUTSIDE the /api prefix. Returns a minimal HTML shell that boots the Vite
// widget bundle (Phase 12) with the resolved config inlined (no-flash). Replaces
// the Next server component src/app/embed/[embedKey]/page.tsx.
//
// frame-ancestors * allows the page to be framed on any customer site (the CSP
// header that lived in next.config.ts).
@Controller('embed')
export class EmbedController {
  constructor(private readonly embed: EmbedService) {}

  private page(bodyInner: string, csp = true): string {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Chat</title>
<style>html,body{margin:0;height:100%;font-family:system-ui,sans-serif;}</style>
</head><body>${bodyInner}</body></html>`;
  }

  private unavailable(message: string): string {
    return this.page(
      `<div style="display:flex;height:100vh;align-items:center;justify-content:center;padding:24px;text-align:center;background:#f9fafb;color:#6b7280;font-size:14px;">${message}</div>`,
    );
  }

  @Get(':key')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Content-Security-Policy', 'frame-ancestors *;')
  async render(@Param('key') key: string, @Res() res: Response): Promise<void> {
    const company = await this.embed.resolveCompanyByEmbedKey(key);
    if (!company) {
      res.send(this.unavailable('This chat widget could not be found.'));
      return;
    }
    if (company.widgetConfig?.enabled === false) {
      res.send(this.unavailable('This chat widget is currently unavailable.'));
      return;
    }

    const wc = company.widgetConfig;
    const config = {
      embedKey: key,
      botName: wc?.botName ?? defaultWidgetConfig.botName,
      welcomeMessage: wc?.welcomeMessage ?? defaultWidgetConfig.welcomeMessage,
      primaryColor: wc?.primaryColor ?? defaultWidgetConfig.primaryColor,
      theme: wc?.theme ?? defaultWidgetConfig.theme,
      avatarUrl: wc?.avatarUrl ?? defaultWidgetConfig.avatarUrl,
      fontFamily: wc?.fontFamily ?? defaultWidgetConfig.fontFamily,
      fontSize: wc?.fontSize ?? defaultWidgetConfig.fontSize,
      borderRadius: wc?.borderRadius ?? defaultWidgetConfig.borderRadius,
      hideHeader: wc?.hideHeader ?? defaultWidgetConfig.hideHeader,
      voiceEnabled: wc?.voiceEnabled ?? defaultWidgetConfig.voiceEnabled,
    };

    // Escape "<" to prevent breaking out of the inline <script> with </script>.
    const inlineConfig = JSON.stringify(config).replace(/</g, '\\u003c');
    const origin = this.embed.getPublicAppUrl();

    res.send(
      this.page(
        `<div id="widget-root"></div>
<script>window.__WIDGET_CONFIG__ = ${inlineConfig};</script>
<link rel="stylesheet" href="${origin}/widget-assets/widget.css" />
<script type="module" src="${origin}/widget-assets/widget.js"></script>`,
      ),
    );
  }
}