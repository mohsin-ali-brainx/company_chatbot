// Matches the payload signed in the original app (src/lib/jwt.ts). Small and
// self-contained: the JWT guard attaches this directly with no DB lookup.
export interface JwtPayload {
  userId: string;
  companyId: string;
  email: string;
}