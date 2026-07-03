import { defaultWidgetConfig, type CompanyDocument, type UserDocument } from '@/models';
import type { CompanyConfigResponse } from '@/types';
import type { BotConfig, ChunkingConfig, WidgetConfig } from '@/lib/validation/auth';

export function toCompanyConfigResponse(
  company: CompanyDocument,
  user: UserDocument
): CompanyConfigResponse {
  const chunkingConfig: ChunkingConfig = {
    strategy: (company.chunkingConfig?.strategy as ChunkingConfig['strategy']) ?? 'auto',
    maxChunkSizeTokens: company.chunkingConfig?.maxChunkSizeTokens ?? 800,
    chunkOverlapTokens: company.chunkingConfig?.chunkOverlapTokens ?? 400,
  };

  const botConfig: BotConfig = {
    systemPrompt: company.botConfig?.systemPrompt ?? '',
    model: company.botConfig?.model ?? 'gpt-4.1-mini',
    temperature: company.botConfig?.temperature ?? 0.2,
  };

  const widgetConfig: WidgetConfig = {
    enabled: company.widgetConfig?.enabled ?? defaultWidgetConfig.enabled,
    primaryColor: company.widgetConfig?.primaryColor ?? defaultWidgetConfig.primaryColor,
    welcomeMessage: company.widgetConfig?.welcomeMessage ?? defaultWidgetConfig.welcomeMessage,
    botName: company.widgetConfig?.botName ?? defaultWidgetConfig.botName,
    position:
      (company.widgetConfig?.position as WidgetConfig['position']) ?? defaultWidgetConfig.position,
    theme: (company.widgetConfig?.theme as WidgetConfig['theme']) ?? defaultWidgetConfig.theme,
    avatarUrl: company.widgetConfig?.avatarUrl ?? defaultWidgetConfig.avatarUrl,
    launcherIcon:
      (company.widgetConfig?.launcherIcon as WidgetConfig['launcherIcon']) ??
      defaultWidgetConfig.launcherIcon,
    fontFamily:
      (company.widgetConfig?.fontFamily as WidgetConfig['fontFamily']) ??
      defaultWidgetConfig.fontFamily,
    fontSize:
      (company.widgetConfig?.fontSize as WidgetConfig['fontSize']) ?? defaultWidgetConfig.fontSize,
    borderRadius:
      (company.widgetConfig?.borderRadius as WidgetConfig['borderRadius']) ??
      defaultWidgetConfig.borderRadius,
    panelWidth: company.widgetConfig?.panelWidth ?? defaultWidgetConfig.panelWidth,
    panelHeight: company.widgetConfig?.panelHeight ?? defaultWidgetConfig.panelHeight,
    hideHeader: company.widgetConfig?.hideHeader ?? defaultWidgetConfig.hideHeader,
  };

  return {
    companyName: company.name,
    email: user.email,
    embedKey: company.embedKey ?? '',
    chunkingConfig,
    botConfig,
    widgetConfig,
  };
}
