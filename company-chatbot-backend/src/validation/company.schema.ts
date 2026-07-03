import { z } from 'zod';
import { botConfigSchema, chunkingConfigSchema, widgetConfigSchema } from './auth.schema';

// Ported from src/lib/validation/company.ts.
export const BOT_MODEL_OPTIONS = ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini', 'gpt-4o'] as const;

export const updateCompanyConfigSchema = z
  .object({
    companyName: z.string().min(2, 'Company name is required'),
    chunkingConfig: chunkingConfigSchema,
    botConfig: botConfigSchema.extend({
      model: z.enum(BOT_MODEL_OPTIONS),
    }),
    widgetConfig: widgetConfigSchema,
  })
  .refine(
    (data) =>
      data.chunkingConfig.strategy === 'auto' ||
      data.chunkingConfig.chunkOverlapTokens <= data.chunkingConfig.maxChunkSizeTokens / 2,
    {
      message: 'Chunk overlap must be at most half of chunk size',
      path: ['chunkingConfig', 'chunkOverlapTokens'],
    },
  );

export type UpdateCompanyConfigInput = z.infer<typeof updateCompanyConfigSchema>;