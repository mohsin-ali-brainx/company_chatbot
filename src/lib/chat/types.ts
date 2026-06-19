export type ChatHistoryMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type ChatRunConfig = {
  systemPrompt: string;
  model: string;
  temperature: number;
  vectorStoreId: string;
  messages: ChatHistoryMessage[];
};

export type ChatUsage = {
  promptTokens: number;
  completionTokens: number;
};

export type ChatStreamChunk =
  | { type: 'token'; content: string }
  | { type: 'usage'; usage: ChatUsage };
