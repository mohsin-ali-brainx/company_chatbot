import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import type { Env } from '../../config/env.validation';
import { AuthError } from '../errors/auth-error';

const GENERIC_SERVER_ERROR_MESSAGE = 'Internal server error';

// Unifies every error into the Next app's `{ error: message }` envelope.
// Critically guards on res.headersSent so it never tries to res.json() after an
// SSE stream has already flushed headers (that would throw / corrupt the stream).
// Registered via APP_FILTER (see app.module.ts) so ConfigService can be injected
// to branch prod vs dev instead of being `new`'d in main.ts.
@Catch()
@Injectable()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  constructor(private readonly config: ConfigService<Env, true>) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = 500;
    let message = GENERIC_SERVER_ERROR_MESSAGE;

    if (exception instanceof AuthError) {
      status = exception.status;
      message = exception.message;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const msg = (body as { message?: unknown }).message;
        if (Array.isArray(msg)) {
          message = msg.join(', ');
        } else if (typeof msg === 'string') {
          message = msg;
        } else {
          message = exception.message;
        }
      }
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    if (status >= 500) {
      this.logger.error(`${req.method} ${req.url} -> ${status}: ${message}`);
      // Never leak raw Mongo/OpenAI/stack error text to clients in production —
      // log the detail server-side (above) and return a generic message instead.
      if (this.config.get('NODE_ENV', { infer: true }) === 'production') {
        message = GENERIC_SERVER_ERROR_MESSAGE;
      }
    }

    // The stream already owns the response — do not attempt to write JSON.
    if (res.headersSent) {
      res.end();
      return;
    }

    res.status(status).json({ error: message });
  }
}
