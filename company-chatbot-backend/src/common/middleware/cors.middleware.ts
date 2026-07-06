import type { NextFunction, Request, Response } from 'express';

// Two CORS policies in one place (the plan's Phase 9). Public widget surfaces are
// reachable from customer origins (governed by WIDGET_ALLOWED_ORIGINS, "*" by
// default); the dashboard API is locked to SPA_ORIGIN.
// Bearer auth means credentials are never used, so a wide-open origin is safe
// (no cookies to steal cross-site) but we still honor an explicit allowlist.
function isPublicPath(path: string): boolean {
  return (
    path.startsWith('/api/public/') ||
    path === '/widget.js' ||
    path.startsWith('/embed/')
  );
}

// "*" (default) allows any origin. Otherwise a comma-separated allowlist —
// matched exactly against the request's Origin header.
function isAllowedWidgetOrigin(
  origin: string | undefined,
  allowedOrigins: string,
): boolean {
  if (allowedOrigins.trim() === '*') {
    return true;
  }
  if (!origin) {
    return false;
  }
  const allowlist = allowedOrigins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return allowlist.includes(origin);
}

export function createCorsMiddleware(
  spaOrigin: string,
  widgetAllowedOrigins = '*',
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;

    if (isPublicPath(req.path)) {
      if (widgetAllowedOrigins.trim() === '*') {
        res.setHeader('Access-Control-Allow-Origin', '*');
      } else if (isAllowedWidgetOrigin(origin, widgetAllowedOrigins)) {
        res.setHeader('Access-Control-Allow-Origin', origin as string);
        res.setHeader('Vary', 'Origin');
      }
    } else if (origin && origin === spaOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }

    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization',
    );
    // Lets fetch-based SSE consumers read the thread id cross-origin.
    res.setHeader('Access-Control-Expose-Headers', 'X-Thread-Id');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }
    next();
  };
}
