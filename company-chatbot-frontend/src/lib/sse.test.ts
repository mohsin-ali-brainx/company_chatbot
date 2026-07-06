import { describe, expect, it } from 'vitest';
import { parseSseChunk } from './sse';

type FakeEvent = { type: string; content?: string };

describe('parseSseChunk', () => {
  it('parses a single complete frame and returns no leftover buffer', () => {
    const { events, buffer } = parseSseChunk<FakeEvent>('', 'data: {"type":"token","content":"hi"}\n\n');
    expect(events).toEqual([{ type: 'token', content: 'hi' }]);
    expect(buffer).toBe('');
  });

  it('carries an incomplete trailing frame over in the returned buffer', () => {
    const { events, buffer } = parseSseChunk<FakeEvent>('', 'data: {"type":"token","content":"hi"}\n\ndata: {"type":"tok');
    expect(events).toEqual([{ type: 'token', content: 'hi' }]);
    expect(buffer).toBe('data: {"type":"tok');
  });

  it('combines a carried-over buffer with the next chunk to complete a frame', () => {
    const first = parseSseChunk<FakeEvent>('', 'data: {"type":"tok');
    const second = parseSseChunk<FakeEvent>(first.buffer, 'en","content":"a"}\n\n');
    expect(second.events).toEqual([{ type: 'token', content: 'a' }]);
    expect(second.buffer).toBe('');
  });

  it('ignores lines that are not a data: frame', () => {
    const { events } = parseSseChunk<FakeEvent>('', ': comment\n\ndata: {"type":"done"}\n\n');
    expect(events).toEqual([{ type: 'done' }]);
  });

  it('parses multiple frames delivered in one chunk', () => {
    const { events } = parseSseChunk<FakeEvent>(
      '',
      'data: {"type":"token","content":"a"}\n\ndata: {"type":"token","content":"b"}\n\n'
    );
    expect(events).toHaveLength(2);
    expect(events[1]).toEqual({ type: 'token', content: 'b' });
  });
});
