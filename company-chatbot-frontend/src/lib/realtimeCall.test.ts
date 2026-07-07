import { describe, expect, it } from 'vitest';
import {
  extractCompletedTurn,
  extractErrorMessage,
  extractFunctionCall,
  parseRealtimeMessage,
} from './realtimeCall';

describe('parseRealtimeMessage', () => {
  it('parses a valid data-channel event', () => {
    expect(parseRealtimeMessage('{"type":"session.created"}')).toEqual({ type: 'session.created' });
  });

  it('returns null for invalid JSON', () => {
    expect(parseRealtimeMessage('not json')).toBeNull();
  });

  it('returns null for JSON missing a string type field', () => {
    expect(parseRealtimeMessage('{"foo":"bar"}')).toBeNull();
  });
});

describe('extractCompletedTurn', () => {
  it('extracts a user turn from an input audio transcription event', () => {
    const turn = extractCompletedTurn({
      type: 'conversation.item.input_audio_transcription.completed',
      item_id: 'item_1',
      transcript: 'What are your hours?',
    });
    expect(turn).toEqual({ role: 'user', content: 'What are your hours?', externalTurnId: 'item_1' });
  });

  it('extracts an assistant turn from a response audio transcript event', () => {
    const turn = extractCompletedTurn({
      type: 'response.audio_transcript.done',
      item_id: 'item_2',
      transcript: 'We are open 9 to 5.',
    });
    expect(turn).toEqual({ role: 'assistant', content: 'We are open 9 to 5.', externalTurnId: 'item_2' });
  });

  it('ignores an empty transcript', () => {
    expect(
      extractCompletedTurn({
        type: 'response.audio_transcript.done',
        item_id: 'item_3',
        transcript: '   ',
      })
    ).toBeNull();
  });

  it('ignores unrelated event types', () => {
    expect(extractCompletedTurn({ type: 'session.created' })).toBeNull();
  });
});

describe('extractFunctionCall', () => {
  it('extracts a search_documents call with its query', () => {
    const call = extractFunctionCall({
      type: 'response.function_call_arguments.done',
      name: 'search_documents',
      call_id: 'call_1',
      arguments: '{"query":"refund policy"}',
    });
    expect(call).toEqual({ callId: 'call_1', query: 'refund policy' });
  });

  it('ignores calls to a different function name', () => {
    expect(
      extractFunctionCall({
        type: 'response.function_call_arguments.done',
        name: 'some_other_tool',
        call_id: 'call_1',
        arguments: '{"query":"x"}',
      })
    ).toBeNull();
  });

  it('ignores malformed arguments JSON', () => {
    expect(
      extractFunctionCall({
        type: 'response.function_call_arguments.done',
        name: 'search_documents',
        call_id: 'call_1',
        arguments: 'not json',
      })
    ).toBeNull();
  });

  it('ignores a missing or empty query', () => {
    expect(
      extractFunctionCall({
        type: 'response.function_call_arguments.done',
        name: 'search_documents',
        call_id: 'call_1',
        arguments: '{"query":""}',
      })
    ).toBeNull();
  });
});

describe('extractErrorMessage', () => {
  it('extracts the message from an error event', () => {
    expect(extractErrorMessage({ type: 'error', error: { message: 'boom' } })).toBe('boom');
  });

  it('falls back to a generic message when the error has no message field', () => {
    expect(extractErrorMessage({ type: 'error', error: {} })).toBe('The call encountered an error.');
  });

  it('returns null for non-error events', () => {
    expect(extractErrorMessage({ type: 'session.created' })).toBeNull();
  });
});
