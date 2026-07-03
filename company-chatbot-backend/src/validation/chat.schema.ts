import { z } from 'zod';
import { MAX_CHAT_MESSAGE_LENGTH } from '../shared/constants';

// Ported from src/lib/validation/chat.ts.
export const chatRequestSchema = z.object({
  threadId: z.string().min(1),
  message: z
    .string()
    .trim()
    .min(1, 'Message is required')
    .max(MAX_CHAT_MESSAGE_LENGTH, `Message must be at most ${MAX_CHAT_MESSAGE_LENGTH} characters`),
});

export const publicChatRequestSchema = z.object({
  embedKey: z.string().min(1),
  visitorId: z.string().min(1).max(100),
  threadId: z.string().min(1).optional(),
  message: z
    .string()
    .trim()
    .min(1, 'Message is required')
    .max(MAX_CHAT_MESSAGE_LENGTH, `Message must be at most ${MAX_CHAT_MESSAGE_LENGTH} characters`),
});

// GET history query params for the public widget.
export const publicChatHistorySchema = z.object({
  embedKey: z.string().min(1),
  threadId: z.string().min(1),
  visitorId: z.string().min(1).max(100),
});

export const createThreadSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
});

export const updateThreadSchema = z.object({
  title: z.string().trim().min(1).max(120),
});

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
export type PublicChatRequestInput = z.infer<typeof publicChatRequestSchema>;
export type PublicChatHistoryInput = z.infer<typeof publicChatHistorySchema>;
export type CreateThreadInput = z.infer<typeof createThreadSchema>;
export type UpdateThreadInput = z.infer<typeof updateThreadSchema>;