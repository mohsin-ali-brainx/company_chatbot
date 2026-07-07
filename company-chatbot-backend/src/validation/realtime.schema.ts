import { z } from 'zod';
import { MAX_CHAT_MESSAGE_LENGTH } from '../shared/constants';

// Mint a voice-call session. Mirrors publicChatRequestSchema minus `message`.
export const realtimeSessionRequestSchema = z.object({
  embedKey: z.string().min(1),
  visitorId: z.string().min(1).max(100),
  threadId: z.string().min(1).optional(),
});

// Called mid-call when the model invokes the search_documents function tool.
export const realtimeSearchRequestSchema = z.object({
  embedKey: z.string().min(1),
  visitorId: z.string().min(1).max(100),
  threadId: z.string().min(1),
  query: z.string().trim().min(1).max(500),
});

// Incremental transcript persistence, one call per completed turn.
export const realtimeTranscriptRequestSchema = z.object({
  embedKey: z.string().min(1),
  visitorId: z.string().min(1).max(100),
  threadId: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  content: z
    .string()
    .trim()
    .min(1)
    .max(MAX_CHAT_MESSAGE_LENGTH, `Content must be at most ${MAX_CHAT_MESSAGE_LENGTH} characters`),
  // The OpenAI Realtime API's own conversation item id — used as the
  // idempotency key so a retried POST doesn't double-insert a Message.
  externalTurnId: z.string().min(1).max(200),
});

export type RealtimeSessionRequestInput = z.infer<typeof realtimeSessionRequestSchema>;
export type RealtimeSearchRequestInput = z.infer<typeof realtimeSearchRequestSchema>;
export type RealtimeTranscriptRequestInput = z.infer<typeof realtimeTranscriptRequestSchema>;
