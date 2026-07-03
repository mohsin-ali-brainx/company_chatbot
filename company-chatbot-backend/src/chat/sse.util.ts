import type { Response } from 'express';
import type { ChatStreamEvent } from '../common/types/dto';

// Node/Express equivalent of src/lib/chat/sse.ts (which used a Web ReadableStream).
// Headers MUST be flushed before the first data chunk — the public chat endpoint
// relies on this to send X-Thread-Id ahead of the token stream.
export function writeSseHeaders(res: Response, extraHeaders?: Record<string, string>): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  // Disable proxy buffering (nginx) so tokens flush immediately.
  res.setHeader('X-Accel-Buffering', 'no');
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      res.setHeader(key, value);
    }
  }
  res.flushHeaders();
}

export function writeSseEvent(res: Response, event: ChatStreamEvent): void {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}