import { randomUUID } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { HydratedDocument } from 'mongoose';
import { OpenAiService } from './openai.service';
import type { CompanyDocument } from '../database/schemas/company.schema';

// Ports src/lib/vector-store.ts. Dev mode returns a `dev-vs-` placeholder; the
// self-heal `ensureRealVectorStore` provisions + persists a real store on first
// use once a real key is configured (mutates + saves the passed document).
@Injectable()
export class VectorStoreService {
  private readonly logger = new Logger(VectorStoreService.name);

  constructor(private readonly openai: OpenAiService) {}

  async createCompanyVectorStore(companyName: string): Promise<string> {
    if (this.openai.isDevKey()) {
      this.logger.warn(`Creating MOCK vector store (dev-vs-*) — isDevKey()=true (company=${companyName})`);
      return `dev-vs-${randomUUID()}`;
    }
    this.logger.log(`Creating real OpenAI vector store (company=${companyName})`);
    const vectorStore = await this.openai.getClient().vectorStores.create({
      name: `${companyName} knowledge base`,
    });
    return vectorStore.id;
  }

  async ensureRealVectorStore(company: HydratedDocument<CompanyDocument>): Promise<string> {
    if (this.openai.isDevKey() || !company.openaiVectorStoreId.startsWith('dev-vs-')) {
      this.logger.log(
        `ensureRealVectorStore: no self-heal needed (isDevKey=${this.openai.isDevKey()}, ` +
          `current id=${company.openaiVectorStoreId})`,
      );
      return company.openaiVectorStoreId;
    }
    this.logger.log(
      `ensureRealVectorStore: self-healing dev placeholder ${company.openaiVectorStoreId} ` +
        `to a real OpenAI vector store (company=${company.name})`,
    );
    const vectorStore = await this.openai.getClient().vectorStores.create({
      name: `${company.name} knowledge base`,
    });
    company.openaiVectorStoreId = vectorStore.id;
    await company.save();
    return vectorStore.id;
  }
}