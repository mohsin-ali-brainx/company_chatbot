// Bearer token persistence. Replaces the HttpOnly cookie of the monolith — the
// SPA now stores the JWT and attaches it as Authorization on every request.
const TOKEN_KEY = 'cw_auth_token';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* ignore storage failures (private mode) */
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Decodes the `exp` (seconds since epoch) claim from a JWT's payload without
 * pulling in a full JWT library — just enough to detect expiry proactively
 * instead of waiting for a 401 round-trip.
 */
export function decodeTokenExpiry(token: string): number | null {
  try {
    const payloadSegment = token.split('.')[1];
    if (!payloadSegment) return null;
    const base64 = payloadSegment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = atob(padded);
    const payload = JSON.parse(json) as { exp?: number };
    return typeof payload.exp === 'number' ? payload.exp : null;
  } catch {
    return null;
  }
}

/** True if the stored token is missing, malformed, or past its `exp` claim. */
export function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  const exp = decodeTokenExpiry(token);
  if (exp === null) return false; // unknown expiry — don't force a logout on a decode miss
  return Date.now() >= exp * 1000;
}