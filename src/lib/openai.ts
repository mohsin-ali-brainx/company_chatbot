import OpenAI from 'openai';
import { isDevOpenAIKey } from './openai-config';

export { isDevOpenAIKey };

let openaiClient: OpenAI | null = null;

export function getOpenAI(): OpenAI {
  if (!openaiClient) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is not defined');
    }
    openaiClient = new OpenAI({ apiKey });
  }
  return openaiClient;
}

export function getVectorBackend(): string {
  return process.env.VECTOR_BACKEND ?? 'openai';
}
