import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { createCorsMiddleware } from './common/middleware/cors.middleware';
import type { Env } from './config/env.validation';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: false });
  const config = app.get(ConfigService<Env, true>);

  // All dashboard/API routes live under /api. Public, un-prefixed paths are
  // excluded (matching the current Next routes): the widget loader, the embed
  // iframe page, and the health check.
  app.setGlobalPrefix('api', {
    exclude: ['widget.js', 'embed/:key', 'health'],
  });

  app.useGlobalFilters(new AllExceptionsFilter());

  // Path-branching CORS: SPA_ORIGIN for the dashboard API, any origin for the
  // public widget surfaces. Registered as raw middleware (not enableCors) because
  // the two policies differ by path.
  app.use(createCorsMiddleware(config.get('SPA_ORIGIN', { infer: true })));

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
}
void bootstrap();