// The untangle point. In the Next app, models imported config TYPES from a
// validation file — an awkward models→validation dependency. Here the direction
// is one-way: validation/ (Zod, shape source of truth) → this file (types +
// defaults) → schemas & documents/ingest. Nothing downstream imports Zod objects.
export type {
  ChunkingConfig,
  BotConfig,
  WidgetConfig,
  CompanyConfig,
} from '../../validation/auth.schema';

import type { BotConfig, ChunkingConfig, WidgetConfig } from '../../validation/auth.schema';

export const defaultChunkingConfig: ChunkingConfig = {
  strategy: 'auto',
  maxChunkSizeTokens: 800,
  chunkOverlapTokens: 400,
};

export const defaultBotConfig: BotConfig = {
  systemPrompt:
    'You are a helpful assistant for this company. Answer using the company knowledge base when relevant. If the answer is not in the knowledge base, say you do not know.',
  model: 'gpt-4.1-mini',
  temperature: 0.2,
};

export const defaultWidgetConfig: WidgetConfig = {
  enabled: true,
  primaryColor: '#FF6A00',
  welcomeMessage: 'Hi! How can I help you today?',
  botName: 'Assistant',
  position: 'bottom-right',
  theme: 'light',
  avatarUrl: '',
  launcherIcon: 'default',
  fontFamily: 'system',
  fontSize: 'md',
  borderRadius: 'rounded',
  panelWidth: 380,
  panelHeight: 560,
  hideHeader: false,
  voiceEnabled: false,
};