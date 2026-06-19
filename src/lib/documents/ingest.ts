import { randomUUID } from 'crypto';
import type { ChunkingConfig } from '@/lib/validation/auth';

type ChunkingStrategy =
  | { type: 'auto' }
  | {
      type: 'static';
      static: {
        max_chunk_size_tokens: number;
        chunk_overlap_tokens: number;
      };
    };

export function buildChunkingStrategy(chunkingConfig: ChunkingConfig): ChunkingStrategy {
  if (chunkingConfig.strategy === 'auto') {
    return { type: 'auto' };
  }

  return {
    type: 'static',
    static: {
      max_chunk_size_tokens: chunkingConfig.maxChunkSizeTokens,
      chunk_overlap_tokens: chunkingConfig.chunkOverlapTokens,
    },
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isDevOpenAIKey(): boolean {
  const apiKey = process.env.OPENAI_API_KEY;
  return !apiKey || apiKey === 'sk-test' || apiKey.startsWith('sk-test');
}

export async function ingestDocumentToVectorStore(params: {
  vectorStoreId: string;
  file: File;
  chunkingConfig: ChunkingConfig;
}): Promise<{ openaiFileId: string; status: 'ready' | 'failed'; errorMessage?: string }> {
  const { vectorStoreId, file, chunkingConfig } = params;

  if (isDevOpenAIKey()) {
    return {
      openaiFileId: `dev-file-${randomUUID()}`,
      status: 'ready',
    };
  }

  const { getOpenAI } = await import('@/lib/openai');
  const openai = getOpenAI();

  try {
    const uploadedFile = await openai.files.create({
      file,
      purpose: 'assistants',
    });

    await openai.vectorStores.files.create(vectorStoreId, {
      file_id: uploadedFile.id,
      chunking_strategy: buildChunkingStrategy(chunkingConfig),
    });

    for (let attempt = 0; attempt < 30; attempt += 1) {
      const vectorStoreFile = await openai.vectorStores.files.retrieve(
        vectorStoreId,
        uploadedFile.id
      );

      if (vectorStoreFile.status === 'completed') {
        return { openaiFileId: uploadedFile.id, status: 'ready' };
      }

      if (vectorStoreFile.status === 'failed') {
        await openai.files.del(uploadedFile.id).catch(() => undefined);
        return {
          openaiFileId: uploadedFile.id,
          status: 'failed',
          errorMessage: 'OpenAI failed to process this document',
        };
      }

      await sleep(2000);
    }

    return {
      openaiFileId: uploadedFile.id,
      status: 'failed',
      errorMessage: 'Document processing timed out',
    };
  } catch (error) {
    return {
      openaiFileId: '',
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : 'Upload failed',
    };
  }
}

export async function removeDocumentFromVectorStore(params: {
  vectorStoreId: string;
  openaiFileId: string;
}): Promise<void> {
  const { vectorStoreId, openaiFileId } = params;

  if (!openaiFileId || openaiFileId.startsWith('dev-file-')) {
    return;
  }

  const { getOpenAI } = await import('@/lib/openai');
  const openai = getOpenAI();

  await openai.vectorStores.files.del(vectorStoreId, openaiFileId).catch(() => undefined);
  await openai.files.del(openaiFileId).catch(() => undefined);
}
