import { connectDB } from '@/lib/db';
import { resolveCompanyByEmbedKey } from '@/lib/widget/embed';
import { WidgetChat } from '@/components/widget/WidgetChat';
import { defaultWidgetConfig } from '@/models';

// Company config is per-request and must never be statically cached.
export const dynamic = 'force-dynamic';

function Unavailable({ message }: { message: string }) {
  return (
    <div className="flex h-screen items-center justify-center bg-gray-50 px-6 text-center">
      <p className="text-sm text-gray-500">{message}</p>
    </div>
  );
}

export default async function EmbedPage({
  params,
}: {
  params: Promise<{ embedKey: string }>;
}) {
  const { embedKey } = await params;

  await connectDB();
  const company = await resolveCompanyByEmbedKey(embedKey);

  if (!company) {
    return <Unavailable message="This chat widget could not be found." />;
  }
  if (company.widgetConfig?.enabled === false) {
    return <Unavailable message="This chat widget is currently unavailable." />;
  }

  const wc = company.widgetConfig;
  const config = {
    botName: wc?.botName ?? defaultWidgetConfig.botName,
    welcomeMessage: wc?.welcomeMessage ?? defaultWidgetConfig.welcomeMessage,
    primaryColor: wc?.primaryColor ?? defaultWidgetConfig.primaryColor,
    theme: (wc?.theme as 'light' | 'dark') ?? defaultWidgetConfig.theme,
    avatarUrl: wc?.avatarUrl ?? defaultWidgetConfig.avatarUrl,
    fontFamily:
      (wc?.fontFamily as 'system' | 'inter' | 'roboto' | 'georgia') ??
      defaultWidgetConfig.fontFamily,
    fontSize: (wc?.fontSize as 'sm' | 'md' | 'lg') ?? defaultWidgetConfig.fontSize,
    borderRadius:
      (wc?.borderRadius as 'rounded' | 'square') ?? defaultWidgetConfig.borderRadius,
    hideHeader: wc?.hideHeader ?? defaultWidgetConfig.hideHeader,
  };

  return (
    <div className="h-screen">
      <WidgetChat
        embedKey={embedKey}
        botName={config.botName}
        welcomeMessage={config.welcomeMessage}
        primaryColor={config.primaryColor}
        theme={config.theme}
        avatarUrl={config.avatarUrl}
        fontFamily={config.fontFamily}
        fontSize={config.fontSize}
        borderRadius={config.borderRadius}
        hideHeader={config.hideHeader}
      />
    </div>
  );
}
