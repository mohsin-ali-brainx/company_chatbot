import { z } from 'zod';

// Single source of truth for process.env. ConfigModule runs `validate` at boot
// so a misconfigured environment fails fast instead of at first request.
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
  TRUST_PROXY: z.string().optional(),

  // OpenAI key may be absent / sk-test* in dev — the app runs in a mocked mode then.
  OPENAI_API_KEY: z.string().optional(),
  VECTOR_BACKEND: z.string().default('openai'),
  // Advisory only: the backend can't force-end an already-open WebRTC call
  // (audio never reaches it), so this is enforced client-side by the widget.
  REALTIME_CALL_MAX_DURATION_SECONDS: z.coerce.number().int().positive().default(600),

  // Origin of the deployed SPA (dashboard) — used for CORS + Socket.IO.
  SPA_ORIGIN: z.string().url().default('http://localhost:5173'),
  // Public origin of THIS backend — used to build widget snippet / iframe src.
  PUBLIC_APP_URL: z.string().url().default('http://localhost:4000'),
  // Comma-separated allowlist for the public widget endpoints, or "*" for any.
  WIDGET_ALLOWED_ORIGINS: z.string().default('*'),
  // Directory of the built widget bundle (frontend `npm run build:widget`),
  // served at /widget-assets and referenced by the /embed shell.
  WIDGET_ASSETS_DIR: z
    .string()
    .default('../company-chatbot-frontend/widget-dist'),
});

export type Env = z.infer<typeof envSchema>;

// Known placeholder/example secrets that must never reach production.
const WEAK_JWT_SECRETS = new Set([
  'change-me-in-production',
  'change-me',
  'changeme',
  'secret',
  'your-secret-key',
]);
const MIN_PRODUCTION_JWT_SECRET_LENGTH = 32;

export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const message = parsed.error.errors
      .map((e) => `${e.path.join('.')}: ${e.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${message}`);
  }

  const env = parsed.data;
  if (env.NODE_ENV === 'production') {
    const secret = env.JWT_SECRET.trim().toLowerCase();
    if (WEAK_JWT_SECRETS.has(secret)) {
      throw new Error(
        'Invalid environment configuration: JWT_SECRET is a known placeholder value and must be replaced in production.',
      );
    }
    if (env.JWT_SECRET.length < MIN_PRODUCTION_JWT_SECRET_LENGTH) {
      throw new Error(
        `Invalid environment configuration: JWT_SECRET must be at least ${MIN_PRODUCTION_JWT_SECRET_LENGTH} characters in production.`,
      );
    }
  }

  return env;
}
