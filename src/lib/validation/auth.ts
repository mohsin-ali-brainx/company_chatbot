import { z } from 'zod';

export const emailSchema = z.string().email('Invalid email address');

export const passwordSchema = z
  .string()
  .min(8, 'At least 8 characters')
  .regex(/[A-Z]/, 'One uppercase letter')
  .regex(/[0-9]/, 'One number');

export const registerSchema = z
  .object({
    companyName: z.string().min(2, 'Company name is required'),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const chunkingConfigSchema = z.object({
  strategy: z.enum(['auto', 'static']),
  maxChunkSizeTokens: z.number().int().min(100).max(4096),
  chunkOverlapTokens: z.number().int().min(0),
});

export const botConfigSchema = z.object({
  systemPrompt: z.string().min(1),
  model: z.string().min(1),
  temperature: z.number().min(0).max(2),
});

export const companyConfigSchema = z.object({
  chunkingConfig: chunkingConfigSchema,
  botConfig: botConfigSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChunkingConfig = z.infer<typeof chunkingConfigSchema>;
export type BotConfig = z.infer<typeof botConfigSchema>;
export type CompanyConfig = z.infer<typeof companyConfigSchema>;
