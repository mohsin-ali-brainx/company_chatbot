import type { BotConfig, ChunkingConfig, WidgetConfig } from '@/lib/validation/auth';

export type DocumentStatus = 'pending' | 'ready' | 'failed';
export type MessageRole = 'user' | 'assistant';

export interface KnowledgeDocument {
  id: string;
  companyId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: DocumentStatus;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentsResponse {
  documents: KnowledgeDocument[];
}

export interface User {
  id: string;
  email: string;
  companyId: string;
}

export interface Company {
  id: string;
  name: string;
  openaiVectorStoreId: string;
}

export interface AuthResponse {
  user: User;
  company: Company;
}

// register/login return the JWT in the body now (Bearer auth).
export interface AuthResponseWithToken extends AuthResponse {
  token: string;
}

export type MeResponse = AuthResponse;

export interface ChatThread {
  id: string;
  companyId: string;
  title: string;
  source: 'dashboard' | 'widget' | 'call';
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  role: MessageRole;
  content: string;
  promptTokens: number;
  completionTokens: number;
  createdAt: string;
}

export interface ThreadsResponse {
  threads: ChatThread[];
}

export interface ThreadDetailResponse {
  thread: ChatThread;
  messages: ChatMessage[];
}

export interface ChatStreamTokenEvent {
  type: 'token';
  content: string;
}

export interface ChatStreamDoneEvent {
  type: 'done';
  messageId: string;
  usage: { promptTokens: number; completionTokens: number };
}

export interface ChatStreamErrorEvent {
  type: 'error';
  message: string;
}

export type ChatStreamEvent = ChatStreamTokenEvent | ChatStreamDoneEvent | ChatStreamErrorEvent;

export interface CompanyConfigResponse {
  companyName: string;
  email: string;
  embedKey: string;
  chunkingConfig: ChunkingConfig;
  botConfig: BotConfig;
  widgetConfig: WidgetConfig;
}

export interface ApiError {
  error: string;
}

export interface WidgetAnalyticsDailyPoint {
  date: string;
  conversations: number;
}

export interface WidgetAnalyticsResponse {
  rangeDays: number;
  totalConversationsAllTime: number;
  conversations: number;
  messages: number;
  avgMessagesPerConversation: number;
  totalTokens: number;
  daily: WidgetAnalyticsDailyPoint[];
}

export interface HealthResponse {
  status: 'ok';
  timestamp: string;
  services: {
    database: 'connected' | 'disconnected' | 'unknown';
    vectorBackend: string;
  };
}