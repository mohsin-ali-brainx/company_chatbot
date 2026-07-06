// Shared SSE-over-fetch parsing, extracted from useChatStream.ts / WidgetChat.tsx
// (both hand-rolled the same `data: <json>\n\n` framing). Kept dependency-free
// and test-friendly: parseSseChunk is pure and used by a unit test, while
// consumeSseStream drives a ReadableStream reader for real usage.

/**
 * Given the running buffer plus a newly decoded chunk, splits out complete
 * `\n\n`-terminated SSE frames and returns the parsed JSON payloads (for
 * lines starting with `data: `) plus the leftover, incomplete buffer tail.
 */
export function parseSseChunk<T>(buffer: string, chunk: string): { events: T[]; buffer: string } {
  const combined = buffer + chunk;
  const parts = combined.split('\n\n');
  const remainder = parts.pop() ?? '';

  const events: T[] = [];
  for (const part of parts) {
    const line = part.trim();
    if (!line.startsWith('data: ')) continue;
    const payload = line.slice(6);
    if (!payload) continue;
    events.push(JSON.parse(payload) as T);
  }

  return { events, buffer: remainder };
}

/**
 * Reads a fetch Response body as an SSE stream, invoking onEvent for each
 * parsed `data: ` frame. Stops when the stream ends.
 */
export async function consumeSseStream<T>(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: T) => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value, { stream: true });
    const result = parseSseChunk<T>(buffer, chunk);
    buffer = result.buffer;
    for (const event of result.events) {
      onEvent(event);
    }
  }
}
