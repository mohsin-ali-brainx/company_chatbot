'use client';

import { cn } from '@/lib/utils';
import type { ChatMessage } from '@/types';

function formatTokenUsage(promptTokens: number, completionTokens: number): string | null {
  const total = promptTokens + completionTokens;
  if (total <= 0) return null;
  return `${promptTokens.toLocaleString()} prompt · ${completionTokens.toLocaleString()} completion`;
}

export function MessageList({
  messages,
  streamingContent,
  isStreaming,
}: {
  messages: ChatMessage[];
  streamingContent: string;
  isStreaming: boolean;
}) {
  if (messages.length === 0 && !streamingContent) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand-light text-2xl">
          💬
        </div>
        <h2 className="text-lg font-semibold text-navy">Start a new conversation</h2>
        <p className="mt-2 max-w-md text-sm text-gray-500">
          Ask questions about your uploaded company documents. Each thread keeps its own isolated
          context.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      {messages.map((message) => {
        const tokenLabel =
          message.role === 'assistant'
            ? formatTokenUsage(message.promptTokens, message.completionTokens)
            : null;

        return (
          <div
            key={message.id}
            className={cn('flex flex-col gap-1', message.role === 'user' ? 'items-end' : 'items-start')}
          >
            <div
              className={cn(
                'max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap',
                message.role === 'user'
                  ? 'bg-white text-navy shadow-card'
                  : 'bg-brand text-white'
              )}
            >
              {message.content}
            </div>
            {tokenLabel ? (
              <span className="px-1 text-xs text-gray-400">{tokenLabel} tokens</span>
            ) : null}
          </div>
        );
      })}

      {streamingContent ? (
        <div className="flex justify-start">
          <div className="max-w-[85%] rounded-2xl bg-brand px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-white">
            {streamingContent}
            {isStreaming ? <span className="ml-1 animate-pulse">▍</span> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
