import { connectDB } from '@/lib/db';
import { resolveCompanyByEmbedKey } from '@/lib/widget/embed';
import { defaultWidgetConfig } from '@/models';

// Public appearance config for the loader script. Unlike /api/public/chat (called
// same-origin from our iframe), THIS is fetched by widget.js running on the
// customer's own site — a cross-origin request — so it must send CORS headers.
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Cache-Control': 'public, max-age=60',
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: Request) {
  try {
    await connectDB();
    const embedKey = new URL(request.url).searchParams.get('embedKey') ?? '';
    const company = await resolveCompanyByEmbedKey(embedKey);

    if (!company) {
      return Response.json({ error: 'Widget not found' }, { status: 404, headers: CORS_HEADERS });
    }

    const wc = company.widgetConfig;
    return Response.json(
      {
        enabled: wc?.enabled ?? defaultWidgetConfig.enabled,
        primaryColor: wc?.primaryColor ?? defaultWidgetConfig.primaryColor,
        position: wc?.position ?? defaultWidgetConfig.position,
        botName: wc?.botName ?? defaultWidgetConfig.botName,
        launcherIcon: wc?.launcherIcon ?? defaultWidgetConfig.launcherIcon,
        avatarUrl: wc?.avatarUrl ?? defaultWidgetConfig.avatarUrl,
        borderRadius: wc?.borderRadius ?? defaultWidgetConfig.borderRadius,
        panelWidth: wc?.panelWidth ?? defaultWidgetConfig.panelWidth,
        panelHeight: wc?.panelHeight ?? defaultWidgetConfig.panelHeight,
      },
      { headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error('Widget config error:', error);
    return Response.json({ error: 'Unable to load widget config' }, { status: 500, headers: CORS_HEADERS });
  }
}
