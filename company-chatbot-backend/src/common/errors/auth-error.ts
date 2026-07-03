// Ported verbatim from the Next app (src/lib/auth/errors.ts). Thrown by services
// that reject a request for auth/authorization reasons; mapped to an HTTP status
// by AllExceptionsFilter so the response shape stays `{ error: message }`.
export class AuthError extends Error {
  status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}