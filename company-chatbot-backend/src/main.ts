import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { json } from 'express';
import { AppModule } from './app.module';
import { createCorsMiddleware } from './common/middleware/cors.middleware';
import type { Env } from './config/env.validation';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: false,
  });
  const config = app.get(ConfigService<Env, true>);

  // Trust exactly one hop (our own reverse proxy/load balancer) so req.ip reads
  // the outermost proxy-appended X-Forwarded-For entry instead of a raw,
  // client-spoofable header (see getClientIp in public-chat.controller.ts).
  // "loopback, linklocal, uniquelocal" trusts private/local addresses only —
  // adjust here (or via TRUST_PROXY) if deployed behind a specific proxy count/IP.
  app.set(
    'trust proxy',
    config.get('TRUST_PROXY', { infer: true }) ||
      'loopback, linklocal, uniquelocal',
  );

  // Security headers. CSP is left to the frontend's own policy for now (X1 in the
  // audit) — disabled here so it doesn't fight the SPA's/widget's own directives.
  // Helmet's default Cross-Origin-Resource-Policy (`same-origin`) is overridden
  // to `cross-origin` for the public widget surfaces only, in createCorsMiddleware
  // below — a customer site's <script src="/widget.js">/<iframe src="/embed/:key">
  // must load cross-origin; dashboard API routes keep the stricter default.
  app.use(helmet({ contentSecurityPolicy: false }));

  // AllExceptionsFilter is registered via APP_FILTER (app.module.ts) so it can
  // inject ConfigService and branch prod vs dev error detail.

  // All dashboard/API routes live under /api. Public, un-prefixed paths are
  // excluded (matching the current Next routes): the widget loader, the embed
  // iframe page, and the health check.
  app.setGlobalPrefix('api', {
    exclude: ['widget.js', 'embed/:key', 'health'],
  });

  // JSON body size limit against oversized payloads. SSE routes (chat/public
  // chat) are POST-in/stream-out and only ever receive small JSON bodies, so a
  // single limit for the whole app is fine — nothing needs to be excluded here.
  app.use(json({ limit: '1mb' }));

  // Path-branching CORS: SPA_ORIGIN for the dashboard API, any origin for the
  // public widget surfaces. Registered as raw middleware (not enableCors) because
  // the two policies differ by path.
  app.use(
    createCorsMiddleware(
      config.get('SPA_ORIGIN', { infer: true }),
      config.get('WIDGET_ALLOWED_ORIGINS', { infer: true }),
    ),
  );

  // Drains in-flight SSE/Mongoose/Socket.IO connections on SIGTERM instead of
  // dropping them when the process exits.
  app.enableShutdownHooks();

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
}
void bootstrap();
