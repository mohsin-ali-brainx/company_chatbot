import { Schema, type InferSchemaType, Types } from 'mongoose';
import {
  defaultBotConfig,
  defaultChunkingConfig,
  defaultWidgetConfig,
} from './config-types';

export const COMPANY_MODEL = 'Company';

// Ported from src/models/Company.ts (schema body unchanged). The hot-reload
// `mongoose.models.X ??` guard is dropped — @nestjs/mongoose registers models.
export const companySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    openaiVectorStoreId: { type: String, required: true },
    // Public, non-secret identifier used by the embeddable website widget.
    // Optional so pre-existing companies load; backfilled via ensureEmbedKey.
    embedKey: { type: String, index: { unique: true, sparse: true } },
    chunkingConfig: {
      strategy: { type: String, enum: ['auto', 'static'], default: defaultChunkingConfig.strategy },
      maxChunkSizeTokens: { type: Number, default: defaultChunkingConfig.maxChunkSizeTokens },
      chunkOverlapTokens: { type: Number, default: defaultChunkingConfig.chunkOverlapTokens },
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
      voiceEnabled: { type: Boolean, default: defaultWidgetConfig.voiceEnabled },
    },
  },
  { timestamps: true },
);

export type CompanyDocument = InferSchemaType<typeof companySchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};