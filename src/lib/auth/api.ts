import { AuthError } from './errors';
import { getAuthSession, requireAuthSession } from './session';
import type { JwtPayload } from '@/lib/jwt';

export async function requireApiAuth(): Promise<JwtPayload> {
  try {
    return requireAuthSession(await getAuthSession());
  } catch {
    throw new AuthError('Unauthorized', 401);
  }
}
