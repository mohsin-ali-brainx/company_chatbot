import type { ChatStreamEvent } from '@/types';

export function formatSseEvent(payload: ChatStreamEvent): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

export function createSseStream(
  handler: (emit: (event: ChatStreamEvent) => void) => Promise<void>
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();

  return new ReadableStream({
    async start(controller) {
      const emit = (event: ChatStreamEvent) => {
        controller.enqueue(encoder.encode(formatSseEvent(event)));
      };

      try {
        await handler(emit);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Chat failed';
        emit({ type: 'error', message });
      } finally {
        controller.close();
      }
    },
  });
}
