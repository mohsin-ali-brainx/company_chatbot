import { randomUUID } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { toFile } from 'openai';
import { OpenAiService } from '../openai/openai.service';
import type { ChunkingConfig } from '../database/schemas/config-types';

type ChunkingStrategy =
  | { type: 'auto' }
  | { type: 'static'; static: { max_chunk_size_tokens: number; chunk_overlap_tokens: number } };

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

export interface IngestFile {
  buffer: Buffer;
  filename: string;
  mimeType: string;
}

export interface IngestResult {
  openaiFileId: string;
  status: 'ready' | 'failed';
  errorMessage?: string;
}

// Ported from src/lib/documents/ingest.ts. The key change: multer gives a Buffer,
// so we wrap it with OpenAI's toFile() to produce an Uploadable before files.create.
@Injectable()
export class IngestService {
  private readonly logger = new Logger(IngestService.name);

  constructor(private readonly openaiService: OpenAiService) {}

  async ingest(params: {
    vectorStoreId: string;
    file: IngestFile;
    chunkingConfig: ChunkingConfig;
  }): Promise<IngestResult> {
    const { vectorStoreId, file, chunkingConfig } = params;

    if (this.openaiService.isDevKey()) {
      this.logger.warn(`Serving MOCK ingest — isDevKey()=true (file=${file.filename})`);
      return { openaiFileId: `dev-file-${randomUUID()}`, status: 'ready' };
    }
    this.logger.log(`Uploading to real OpenAI (file=${file.filename}, vectorStoreId=${vectorStoreId})`);

    const openai = this.openaiService.getClient();

    try {
      const uploadable = await toFile(file.buffer, file.filename, { type: file.mimeType });
      const uploadedFile = await openai.files.create({ file: uploadable, purpose: 'assistants' });

      await openai.vectorStores.files.create(vectorStoreId, {
        file_id: uploadedFile.id,
        chunking_strategy: buildChunkingStrategy(chunkingConfig),
      });

      for (let attempt = 0; attempt < 30; attempt += 1) {
        const vectorStoreFile = await openai.vectorStores.files.retrieve(uploadedFile.id, {
          vector_store_id: vectorStoreId,
        });
        if (vectorStoreFile.status === 'completed') {
          return { openaiFileId: uploadedFile.id, status: 'ready' };
        }
        if (vectorStoreFile.status === 'failed') {
          await openai.files.delete(uploadedFile.id).catch(() => undefined);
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

  async remove(params: { vectorStoreId: string; openaiFileId: string }): Promise<void> {
    const { vectorStoreId, openaiFileId } = params;
    if (!openaiFileId || openaiFileId.startsWith('dev-file-')) {
      return;
    }
    const openai = this.openaiService.getClient();
    await openai.vectorStores.files
      .delete(openaiFileId, { vector_store_id: vectorStoreId })
      .catch(() => undefined);
    await openai.files.delete(openaiFileId).catch(() => undefined);
  }
}