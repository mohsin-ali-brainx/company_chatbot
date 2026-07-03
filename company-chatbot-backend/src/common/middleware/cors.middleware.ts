import type { NextFunction, Request, Response } from 'express';

// Two CORS policies in one place (the plan's Phase 9). Public widget surfaces are
// reachable from ANY customer origin; the dashboard API is locked to SPA_ORIGIN.
// Bearer auth means credentials are never used, so `*` is safe for public routes.
function isPublicPath(path: string): boolean {
  return (
    path.startsWith('/api/public/') ||
    path === '/widget.js' ||
    path.startsWith('/embed/')
  );
}

export function createCorsMiddleware(spaOrigin: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;

    if (isPublicPath(req.path)) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (origin && origin === spaOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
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