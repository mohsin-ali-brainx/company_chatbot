// Ported from src/lib/chat/types.ts.
export interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRunConfig {
  systemPrompt: string;
  model: string;
  temperature: number;
  vectorStoreId: string;
  messages: ChatHistoryMessage[];
}

export interface ChatUsage {
  promptTokens: number;
  completionTokens: number;
}

export type ChatStreamChunk =
  | { type: 'token'; content: string }
  | { type: 'usage'; usage: ChatUsage };