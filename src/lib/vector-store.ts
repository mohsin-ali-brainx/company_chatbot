import { randomUUID } from 'crypto';
import { getOpenAI } from '@/lib/openai';
import { isDevOpenAIKey } from '@/lib/openai-config';

export async function createCompanyVectorStore(companyName: string): Promise<string> {
  if (isDevOpenAIKey()) {
    return `dev-vs-${randomUUID()}`;
  }

  const vectorStore = await getOpenAI().vectorStores.create({
    name: `${companyName} knowledge base`,
  });

  return vectorStore.id;
}
