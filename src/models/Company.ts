import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import type { BotConfig, ChunkingConfig, WidgetConfig } from '@/lib/validation/auth';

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
};

const companySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    openaiVectorStoreId: { type: String, required: true },
    // Public, non-secret identifier used by the embeddable website widget.
    // Optional in schema so pre-existing companies load; backfilled via ensureEmbedKey.
    embedKey: { type: String, index: { unique: true, sparse: true } },
    chunkingConfig: {
      strategy: { type: String, enum: ['auto', 'static'], default: defaultChunkingConfig.strategy },
      maxChunkSizeTokens: {
        type: Number,
        default: defaultChunkingConfig.maxChunkSizeTokens,
      },
      chunkOverlapTokens: {
        type: Number,
        default: defaultChunkingConfig.chunkOverlapTokens,
      },
    },
    botConfig: {
      systemPrompt: { type: String, default: defaultBotConfig.systemPrompt },
      model: { type: String, default: defaultBotConfig.model },
      temperature: { type: Number, default: defaultBotConfig.temperature },
    },
    widgetConfig: {
      enabled: { type: Boolean, default: defaultWidgetConfig.enabled },
      primaryColor: { type: String, default: defaultWidgetConfig.primaryColor },
      welcomeMessage: { type: String, default: defaultWidgetConfig.welcomeMessage },
      botName: { type: String, default: defaultWidgetConfig.botName },
      position: {
        type: String,
        enum: ['bottom-right', 'bottom-left'],
        default: defaultWidgetConfig.position,
      },
      theme: { type: String, enum: ['light', 'dark'], default: defaultWidgetConfig.theme },
      avatarUrl: { type: String, default: defaultWidgetConfig.avatarUrl },
      launcherIcon: {
        type: String,
        enum: ['default', 'logo'],
        default: defaultWidgetConfig.launcherIcon,
      },
      fontFamily: {
        type: String,
        enum: ['system', 'inter', 'roboto', 'georgia'],
        default: defaultWidgetConfig.fontFamily,
      },
      fontSize: { type: String, enum: ['sm', 'md', 'lg'], default: defaultWidgetConfig.fontSize },
      borderRadius: {
        type: String,
        enum: ['rounded', 'square'],
        default: defaultWidgetConfig.borderRadius,
      },
      panelWidth: { type: Number, default: defaultWidgetConfig.panelWidth },
      panelHeight: { type: Number, default: defaultWidgetConfig.panelHeight },
      hideHeader: { type: Boolean, default: defaultWidgetConfig.hideHeader },
    },
  },
  { timestamps: true }
);

export type CompanyDocument = InferSchemaType<typeof companySchema> & {
  _id: mongoose.Types.ObjectId;
};

export const CompanyModel =
  (mongoose.models.Company as Model<CompanyDocument>) ??
  mongoose.model<CompanyDocument>('Company', companySchema);
