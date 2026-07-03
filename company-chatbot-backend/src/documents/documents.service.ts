import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { COMPANY_MODEL, type CompanyDocument } from '../database/schemas/company.schema';
import {
  KNOWLEDGE_DOCUMENT_MODEL,
  type DocumentDocument,
} from '../database/schemas/document.schema';
import { defaultChunkingConfig } from '../database/schemas/config-types';
import type { ChunkingConfig } from '../database/schemas/config-types';
import { companyResourceFilter } from '../common/scope/company-scope.util';
import { VectorStoreService } from '../openai/vector-store.service';
import { IngestService, type IngestFile } from './ingest.service';
import { toKnowledgeDocument } from './document.serializer';

@Injectable()
export class DocumentsService {
  constructor(
    @InjectModel(COMPANY_MODEL) private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(KNOWLEDGE_DOCUMENT_MODEL) private readonly docModel: Model<DocumentDocument>,
    private readonly vectorStore: VectorStoreService,
    private readonly ingest: IngestService,
  ) {}

  async list(companyId: string) {
    const documents = await this.docModel.find({ companyId }).sort({ createdAt: -1 });
    return { documents: documents.map(toKnowledgeDocument) };
  }

  async upload(companyId: string, file: IngestFile & { size: number }) {
    const company = await this.companyModel.findById(companyId);
    if (!company) {
      throw new NotFoundException('Company not found');
    }

    const chunkingConfig: ChunkingConfig = {
      strategy:
        (company.chunkingConfig?.strategy as ChunkingConfig['strategy']) ??
        defaultChunkingConfig.strategy,
      maxChunkSizeTokens:
        company.chunkingConfig?.maxChunkSizeTokens ?? defaultChunkingConfig.maxChunkSizeTokens,
      chunkOverlapTokens:
        company.chunkingConfig?.chunkOverlapTokens ?? defaultChunkingConfig.chunkOverlapTokens,
    };

    const pending = await this.docModel.create({
      companyId,
      filename: file.filename,
      mimeType: file.mimeType || 'application/octet-stream',
      sizeBytes: file.size,
      status: 'pending',
    });

    // Self-heal a dev-vs- placeholder to a real vector store if a key is now set.
    const vectorStoreId = await this.vectorStore.ensureRealVectorStore(company);

    const ingestion = await this.ingest.ingest({ vectorStoreId, file, chunkingConfig });

    pending.openaiFileId = ingestion.openaiFileId;
    pending.status = ingestion.status;
    pending.errorMessage = ingestion.errorMessage ?? null;
    await pending.save();

    return { document: toKnowledgeDocument(pending) };
  }

  async remove(companyId: string, id: string) {
    const filter = companyResourceFilter(companyId, id);
    if (!filter) {
      throw new BadRequestException('Invalid document id');
    }
    const document = await this.docModel.findOne(filter);
    if (!document) {
      throw new NotFoundException('Document not found');
    }
    const company = await this.companyModel.findById(companyId);
    if (company && document.openaiFileId) {
      await this.ingest.remove({
        vectorStoreId: company.openaiVectorStoreId,
        openaiFileId: document.openaiFileId,
      });
    }
    await document.deleteOne();
    return { success: true };
  }
}