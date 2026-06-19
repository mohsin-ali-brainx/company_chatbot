import type { MessageDocument, ThreadDocument } from '@/models';
import type { ChatMessage, ChatThread } from '@/types';

export function toChatThread(thread: ThreadDocument): ChatThread {
  return {
    id: thread._id.toString(),
    companyId: thread.companyId.toString(),
    title: thread.title,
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
