import type { CompanyDocument, UserDocument } from '@/models';
import type { CompanyConfigResponse } from '@/types';
import type { BotConfig, ChunkingConfig } from '@/lib/validation/auth';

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

  return {
    companyName: company.name,
    email: user.email,
    chunkingConfig,
    botConfig,
  };
}
