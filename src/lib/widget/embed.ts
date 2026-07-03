import { randomBytes } from 'crypto';
import type { HydratedDocument } from 'mongoose';
import { CompanyModel, type CompanyDocument } from '@/models';

/**
 * Generates a public, non-secret embed key for the website widget.
 * It only names a company (no auth power) and is safe to ship in client HTML.
 */
export function generateEmbedKey(): string {
  return `pk_${randomBytes(18).toString('hex')}`;
}

/**
 * Resolves a company from its public embed key. Returns null for missing/malformed keys.
 * No JWT / cookie involved — this is the anonymous public-widget entry point.
 */
export async function resolveCompanyByEmbedKey(
  embedKey: string
): Promise<HydratedDocument<CompanyDocument> | null> {
  if (!embedKey || !embedKey.startsWith('pk_')) {
    return null;
  }
  return CompanyModel.findOne({ embedKey });
}

/**
 * Backfills an embed key for companies created before this feature existed.
 * Mirrors the ensureRealVectorStore self-heal pattern — first access provisions + persists.
 */
export async function ensureEmbedKey(
  company: HydratedDocument<CompanyDocument>
): Promise<string> {
  if (company.embedKey) {
    return company.embedKey;
  }
  company.embedKey = generateEmbedKey();
  await company.save();
  return company.embedKey;
}

/**
 * Absolute base URL of this app, used to build the widget snippet + iframe src.
 * Prefers PUBLIC_APP_URL (stable across environments); falls back to the request origin.
 */
export function getPublicAppUrl(request: Request): string {
  const configured = process.env.PUBLIC_APP_URL;
  if (configured) {
    return configured.replace(/\/$/, '');
  }
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}
