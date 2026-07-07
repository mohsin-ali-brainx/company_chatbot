import type { CompanyDocument } from '../database/schemas/company.schema';
import type { UserDocument } from '../database/schemas/user.schema';
import { defaultWidgetConfig } from '../database/schemas/config-types';
import type { BotConfig, ChunkingConfig, WidgetConfig } from '../database/schemas/config-types';
import type { CompanyConfigResponse } from '../common/types/dto';

// Ported from src/lib/company/serialize.ts — defensive `?? default` fallbacks so
// partially-populated documents still serialize to a complete config.
export function toCompanyConfigResponse(
  company: CompanyDocument,
  user: UserDocument,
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

  const wc = company.widgetConfig;
  const widgetConfig: WidgetConfig = {
    enabled: wc?.enabled ?? defaultWidgetConfig.enabled,
    primaryColor: wc?.primaryColor ?? defaultWidgetConfig.primaryColor,
    welcomeMessage: wc?.welcomeMessage ?? defaultWidgetConfig.welcomeMessage,
    botName: wc?.botName ?? defaultWidgetConfig.botName,
    position: (wc?.position as WidgetConfig['position']) ?? defaultWidgetConfig.position,
    theme: (wc?.theme as WidgetConfig['theme']) ?? defaultWidgetConfig.theme,
    avatarUrl: wc?.avatarUrl ?? defaultWidgetConfig.avatarUrl,
    launcherIcon: (wc?.launcherIcon as WidgetConfig['launcherIcon']) ?? defaultWidgetConfig.launcherIcon,
    fontFamily: (wc?.fontFamily as WidgetConfig['fontFamily']) ?? defaultWidgetConfig.fontFamily,
    fontSize: (wc?.fontSize as WidgetConfig['fontSize']) ?? defaultWidgetConfig.fontSize,
    borderRadius: (wc?.borderRadius as WidgetConfig['borderRadius']) ?? defaultWidgetConfig.borderRadius,
    panelWidth: wc?.panelWidth ?? defaultWidgetConfig.panelWidth,
    panelHeight: wc?.panelHeight ?? defaultWidgetConfig.panelHeight,
    hideHeader: wc?.hideHeader ?? defaultWidgetConfig.hideHeader,
    voiceEnabled: wc?.voiceEnabled ?? defaultWidgetConfig.voiceEnabled,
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