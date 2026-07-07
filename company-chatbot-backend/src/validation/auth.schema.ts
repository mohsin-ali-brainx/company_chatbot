import { z } from 'zod';

// Ported verbatim from the Next app (src/lib/validation/auth.ts). This file is
// the single source of truth for config SHAPES; database/schemas/config-types.ts
// re-exports the inferred types + defaults so no schema imports a Zod object.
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

export const WIDGET_FONT_OPTIONS = ['system', 'inter', 'roboto', 'georgia'] as const;

export const widgetConfigSchema = z.object({
  enabled: z.boolean(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Enter a valid hex color (e.g. #FF6A00)'),
  welcomeMessage: z.string().trim().min(1, 'Welcome message is required').max(300),
  botName: z.string().trim().min(1, 'Bot name is required').max(60),
  position: z.enum(['bottom-right', 'bottom-left']),
  theme: z.enum(['light', 'dark']),
  avatarUrl: z.literal('').or(z.string().url('Enter a valid image URL')),
  // Reuses avatarUrl as the launcher button image when set to 'logo' — no second image field.
  launcherIcon: z.enum(['default', 'logo']),
  fontFamily: z.enum(WIDGET_FONT_OPTIONS),
  fontSize: z.enum(['sm', 'md', 'lg']),
  borderRadius: z.enum(['rounded', 'square']),
  panelWidth: z.number().int().min(300).max(480),
  panelHeight: z.number().int().min(400).max(720),
  hideHeader: z.boolean(),
  voiceEnabled: z.boolean(),
});

export const companyConfigSchema = z.object({
  chunkingConfig: chunkingConfigSchema,
  botConfig: botConfigSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChunkingConfig = z.infer<typeof chunkingConfigSchema>;
export type BotConfig = z.infer<typeof botConfigSchema>;
export type WidgetConfig = z.infer<typeof widgetConfigSchema>;
export type CompanyConfig = z.infer<typeof companyConfigSchema>;