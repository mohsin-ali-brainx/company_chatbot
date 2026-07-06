import { Body, Controller, Get, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RateLimitService } from '../ratelimit/rate-limit.service';
import {
  WIDGET_CHAT_RATE_LIMIT_MAX,
  WIDGET_CHAT_RATE_LIMIT_WINDOW_MS,
} from '../shared/constants';
import {
  publicChatHistorySchema,
  publicChatRequestSchema,
  type PublicChatHistoryInput,
  type PublicChatRequestInput,
} from '../validation/chat.schema';
import { writeSseEvent, writeSseHeaders } from '../chat/sse.util';
import { PublicChatService } from './public-chat.service';

// req.ip is derived by Express from the socket address, only trusting
// X-Forwarded-For up to the hop count/subnets configured via `trust proxy`
// (see main.ts) — unlike reading the header directly, a client can't spoof a
// fresh IP per-request to bypass the rate limiter.
function getClientIp(req: Request): string {
  return req.ip ?? 'unknown';
}

// Anonymous widget chat. Called same-origin from our /embed iframe, so no CORS
// handling here. Company is resolved from the public embed key (no JWT).
@Controller('public/chat')
export class PublicChatController {
  constructor(
    private readonly publicChat: PublicChatService,
    private readonly rateLimit: RateLimitService,
  ) {}

  @Get()
  history(
    @Query(new ZodValidationPipe(publicChatHistorySchema))
    query: PublicChatHistoryInput,
  ) {
    return this.publicChat.getHistory(query);
  }

  @Post()
  async send(
    @Body(new ZodValidationPipe(publicChatRequestSchema))
    body: PublicChatRequestInput,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const ip = getClientIp(req);
    const rl = this.rateLimit.check(
      `public-chat:${body.embedKey}:${ip}`,
      WIDGET_CHAT_RATE_LIMIT_MAX,
      WIDGET_CHAT_RATE_LIMIT_WINDOW_MS,
    );
    if (!rl.allowed) {
      const retryAfter = Math.ceil((rl.resetAt - Date.now()) / 1000);
      res.status(429).setHeader('Retry-After', String(retryAfter));
      res.json({
        error: 'Too many messages. Please wait a moment before sending again.',
      });
      return;
    }

    // Thread must be resolved BEFORE headers flush so X-Thread-Id can be sent.
    const prepared = await this.publicChat.prepare(body);

    const ac = new AbortController();
    req.on('close', () => ac.abort());

    writeSseHeaders(res, { 'X-Thread-Id': prepared.threadId });
    try {
      for await (const event of this.publicChat.generate(prepared, ac.signal)) {
        writeSseEvent(res, event);
      }
    } finally {
      res.end();
    }
  }
}
