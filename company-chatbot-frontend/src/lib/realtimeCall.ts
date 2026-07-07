// Pure helpers for the OpenAI Realtime API's WebRTC data-channel event stream,
// kept separate from useRealtimeCall.ts so the event-shape parsing is
// unit-testable without a real RTCPeerConnection/data channel.

export type RealtimeServerEvent = { type: string; [key: string]: unknown };

export function parseRealtimeMessage(raw: string): RealtimeServerEvent | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && typeof (parsed as { type?: unknown }).type === 'string') {
      return parsed as RealtimeServerEvent;
    }
    return null;
  } catch {
    return null;
  }
}

export interface CompletedTurn {
  role: 'user' | 'assistant';
  content: string;
  externalTurnId: string;
}

// The visitor's own words only become text if input_audio_transcription is on
// (session-mint enables it); the assistant's spoken text arrives as a
// separate transcript-done event. Both carry an item_id we use as the
// idempotency key for transcript persistence.
export function extractCompletedTurn(event: RealtimeServerEvent): CompletedTurn | null {
  if (
    event.type === 'conversation.item.input_audio_transcription.completed' &&
    typeof event.item_id === 'string' &&
    typeof event.transcript === 'string' &&
    event.transcript.trim()
  ) {
    return { role: 'user', content: event.transcript, externalTurnId: event.item_id };
  }
  if (
    event.type === 'response.audio_transcript.done' &&
    typeof event.item_id === 'string' &&
    typeof event.transcript === 'string' &&
    event.transcript.trim()
  ) {
    return { role: 'assistant', content: event.transcript, externalTurnId: event.item_id };
  }
  return null;
}

export interface FunctionCallRequest {
  callId: string;
  query: string;
}

// The Realtime session is configured with a single `search_documents`
// function tool (see backend PublicRealtimeCallService) — this is what makes
// voice answers groundable in the company's uploaded documents.
export function extractFunctionCall(event: RealtimeServerEvent): FunctionCallRequest | null {
  if (
    event.type !== 'response.function_call_arguments.done' ||
    event.name !== 'search_documents' ||
    typeof event.call_id !== 'string' ||
    typeof event.arguments !== 'string'
  ) {
    return null;
  }
  try {
    const args = JSON.parse(event.arguments) as { query?: unknown };
    if (typeof args.query !== 'string' || !args.query.trim()) return null;
    return { callId: event.call_id, query: args.query };
  } catch {
    return null;
  }
}

export function extractErrorMessage(event: RealtimeServerEvent): string | null {
  if (event.type !== 'error') return null;
  const error = event.error;
  if (error && typeof error === 'object' && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return 'The call encountered an error.';
}
