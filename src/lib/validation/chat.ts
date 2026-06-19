import { z } from 'zod';
import { MAX_CHAT_MESSAGE_LENGTH } from '@/lib/constants';

export const chatRequestSchema = z.object({
  threadId: z.string().min(1),
  message: z
    .string()
    .trim()
    .min(1, 'Message is required')
    .max(MAX_CHAT_MESSAGE_LENGTH, `Message must be at most ${MAX_CHAT_MESSAGE_LENGTH} characters`),
});

export const createThreadSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
});

export const updateThreadSchema = z.object({
  title: z.string().trim().min(1).max(120),
});

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
export type CreateThreadInput = z.infer<typeof createThreadSchema>;
export type UpdateThreadInput = z.infer<typeof updateThreadSchema>;
