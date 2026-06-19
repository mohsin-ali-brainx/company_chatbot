import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import type { BotConfig, ChunkingConfig } from '@/lib/validation/auth';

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

const companySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    openaiVectorStoreId: { type: String, required: true },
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
  },
  { timestamps: true }
);

export type CompanyDocument = InferSchemaType<typeof companySchema> & {
  _id: mongoose.Types.ObjectId;
};

export const CompanyModel =
  (mongoose.models.Company as Model<CompanyDocument>) ??
  mongoose.model<CompanyDocument>('Company', companySchema);
