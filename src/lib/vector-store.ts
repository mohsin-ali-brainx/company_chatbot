import { randomUUID } from 'crypto';
import type { HydratedDocument } from 'mongoose';
import { getOpenAI } from '@/lib/openai';
import { isDevOpenAIKey } from '@/lib/openai-config';
import type { CompanyDocument } from '@/models/Company';

export async function createCompanyVectorStore(companyName: string): Promise<string> {
  if (isDevOpenAIKey()) {
    return `dev-vs-${randomUUID()}`;
  }

  const vectorStore = await getOpenAI().vectorStores.create({
    name: `${companyName} knowledge base`,
  });

  return vectorStore.id;
}

/**
 * A company registered while OPENAI_API_KEY was unset/dev gets a fake
 * `dev-vs-...` placeholder id. If a real key is configured later, that
 * placeholder is invalid against the real API — provision a real vector
 * store on first use and persist it so it only happens once.
 */
export async function ensureRealVectorStore(
  company: HydratedDocument<CompanyDocument>
): Promise<string> {
  if (isDevOpenAIKey() || !company.openaiVectorStoreId.startsWith('dev-vs-')) {
    return company.openaiVectorStoreId;
  }

  const vectorStore = await getOpenAI().vectorStores.create({
    name: `${company.name} knowledge base`,
  });

  company.openaiVectorStoreId = vectorStore.id;
  await company.save();

  return vectorStore.id;
}
