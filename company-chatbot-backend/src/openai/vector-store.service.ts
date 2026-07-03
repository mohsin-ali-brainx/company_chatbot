import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import type { HydratedDocument } from 'mongoose';
import { OpenAiService } from './openai.service';
import type { CompanyDocument } from '../database/schemas/company.schema';

// Ports src/lib/vector-store.ts. Dev mode returns a `dev-vs-` placeholder; the
// self-heal `ensureRealVectorStore` provisions + persists a real store on first
// use once a real key is configured (mutates + saves the passed document).
@Injectable()
export class VectorStoreService {
  constructor(private readonly openai: OpenAiService) {}

  async createCompanyVectorStore(companyName: string): Promise<string> {
    if (this.openai.isDevKey()) {
      return `dev-vs-${randomUUID()}`;
    }
    const vectorStore = await this.openai.getClient().vectorStores.create({
      name: `${companyName} knowledge base`,
    });
    return vectorStore.id;
  }

  async ensureRealVectorStore(company: HydratedDocument<CompanyDocument>): Promise<string> {
    if (this.openai.isDevKey() || !company.openaiVectorStoreId.startsWith('dev-vs-')) {
      return company.openaiVectorStoreId;
    }
    const vectorStore = await this.openai.getClient().vectorStores.create({
      name: `${company.name} knowledge base`,
    });
    company.openaiVectorStoreId = vectorStore.id;
    await company.save();
    return vectorStore.id;
  }
}