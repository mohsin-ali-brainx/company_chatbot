import type { MessageDocument } from '../database/schemas/message.schema';
import type { ThreadDocument } from '../database/schemas/thread.schema';
import type { ChatMessage, ChatThread } from '../common/types/dto';

// Ported from src/lib/threads/serialize.ts.
export function toChatThread(thread: ThreadDocument): ChatThread {
  return {
    id: thread._id.toString(),
    companyId: thread.companyId.toString(),
    title: thread.title,
    source: (thread.source as ChatThread['source']) ?? 'dashboard',
    createdAt: thread.createdAt.toISOString(),
    updatedAt: thread.updatedAt.toISOString(),
  };
}

export function toChatMessage(message: MessageDocument): ChatMessage {
  return {
    id: message._id.toString(),
    threadId: message.threadId.toString(),
    role: message.role,
    content: message.content,
    promptTokens: message.promptTokens,
    completionTokens: message.completionTokens,
    createdAt: message.createdAt.toISOString(),
  };
}

export function buildThreadTitle(message: string): string {
  const trimmed = message.trim().replace(/\s+/g, ' ');
  if (trimmed.length <= 48) return trimmed;
  return `${trimmed.slice(0, 48)}...`;
}