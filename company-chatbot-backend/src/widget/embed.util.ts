import { randomBytes } from 'crypto';

// Pure helpers ported from src/lib/widget/embed.ts. The model-backed functions
// (resolveCompanyByEmbedKey, ensureEmbedKey) live in EmbedService (Phase 8).

/**
 * Public, non-secret embed key for the website widget. It only names a company
 * (no auth power) and is safe to ship in client HTML.
 */
export function generateEmbedKey(): string {
  return `pk_${randomBytes(18).toString('hex')}`;
}