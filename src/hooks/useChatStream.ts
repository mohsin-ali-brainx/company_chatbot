'use client';

import { useCallback, useRef, useState } from 'react';
import type { ChatMessage, ChatStreamEvent } from '@/types';

type StreamCallbacks = {
  onToken: (content: string) => void;
  onDone: (payload: { messageId: string; usage: { promptTokens: number; completionTokens: number } }) => void;
  onError: (message: string) => void;
};

export function useChatStream() {
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const sendMessage = useCallback(
    async (threadId: string, message: string, callbacks: StreamCallbacks) => {
      stop();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          credentials: 'include',
          body: JSON.stringify({ threadId, message }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(payload?.error ?? 'Unable to send message');
        }

        if (!response.body) {
          throw new Error('No response stream');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() ?? '';

          for (const part of parts) {
            const line = part.trim();
            if (!line.startsWith('data: ')) continue;

            const event = JSON.parse(line.slice(6)) as ChatStreamEvent;
            if (event.type === 'token') callbacks.onToken(event.content);
            if (event.type === 'done') callbacks.onDone(event);
            if (event.type === 'error') callbacks.onError(event.message);
          }
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : 'Unable to send message';
        callbacks.onError(message);
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [stop]
  );

  return { sendMessage, stop, isStreaming };
}

export type { ChatMessage };
