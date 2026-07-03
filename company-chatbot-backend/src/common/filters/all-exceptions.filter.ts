import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthError } from '../errors/auth-error';

// Unifies every error into the Next app's `{ error: message }` envelope.
// Critically guards on res.headersSent so it never tries to res.json() after an
// SSE stream has already flushed headers (that would throw / corrupt the stream).
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = 500;
    let message = 'Internal server error';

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
        message = Array.isArray(msg) ? msg.join(', ') : String(msg ?? exception.message);
      }
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    if (status >= 500) {
      this.logger.error(`${req.method} ${req.url} -> ${status}: ${message}`);
    }

    // The stream already owns the response — do not attempt to write JSON.
    if (res.headersSent) {
      res.end();
      return;
    }

    res.status(status).json({ error: message });
  }
}