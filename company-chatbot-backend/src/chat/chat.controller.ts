import { Body, Controller, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RateLimitService } from '../ratelimit/rate-limit.service';
import {
  CHAT_RATE_LIMIT_MAX,
  CHAT_RATE_LIMIT_WINDOW_MS,
} from '../shared/constants';
import {
  chatRequestSchema,
  type ChatRequestInput,
} from '../validation/chat.schema';
import type { JwtPayload } from '../common/types/jwt-payload';
import { ChatService } from './chat.service';
import { writeSseEvent, writeSseHeaders } from './sse.util';

@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly rateLimit: RateLimitService,
  ) {}

  // @Res() opts out of Nest's response handling — we own res.end(). @Sse() can't
  // set arbitrary headers or match the token/done/error protocol, so we write raw.
  @Post()
  async handleChat(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(chatRequestSchema)) body: ChatRequestInput,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const rl = this.rateLimit.check(
      `chat:${user.companyId}`,
      CHAT_RATE_LIMIT_MAX,
      CHAT_RATE_LIMIT_WINDOW_MS,
    );
    if (!rl.allowed) {
      const retryAfter = Math.ceil((rl.resetAt - Date.now()) / 1000);
      res.status(429).setHeader('Retry-After', String(retryAfter));
      res.json({
        error: 'Too many messages. Please wait before sending again.',
      });
      return;
    }

    // Runs before headers flush; a thrown NotFound/BadRequest is handled by the
    // global filter as normal JSON (headersSent is still false here).
    const prepared = await this.chat.prepareUserTurn(user.companyId, body);

    const ac = new AbortController();
    req.on('close', () => ac.abort());

    writeSseHeaders(res);
    try {
      for await (const event of this.chat.generate(
        user.companyId,
        prepared,
        ac.signal,
      )) {
        writeSseEvent(res, event);
      }
    } finally {
      // Guarantees res.end() runs (and the 'close' listener above stops mattering)
      // even if writeSseEvent/generate throws mid-stream.
      res.end();
    }
  }
}
