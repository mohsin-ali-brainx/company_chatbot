import { Body, Controller, HttpException, HttpStatus, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RateLimitService } from '../ratelimit/rate-limit.service';
import {
  REALTIME_CALL_SEARCH_RATE_LIMIT_MAX,
  REALTIME_CALL_SEARCH_RATE_LIMIT_WINDOW_MS,
  REALTIME_CALL_SESSION_DAILY_RATE_LIMIT_MAX,
  REALTIME_CALL_SESSION_DAILY_RATE_LIMIT_WINDOW_MS,
  REALTIME_CALL_SESSION_RATE_LIMIT_MAX,
  REALTIME_CALL_SESSION_RATE_LIMIT_WINDOW_MS,
  REALTIME_CALL_TRANSCRIPT_RATE_LIMIT_MAX,
  REALTIME_CALL_TRANSCRIPT_RATE_LIMIT_WINDOW_MS,
} from '../shared/constants';
import {
  realtimeSearchRequestSchema,
  realtimeSessionRequestSchema,
  realtimeTranscriptRequestSchema,
  type RealtimeSearchRequestInput,
  type RealtimeSessionRequestInput,
  type RealtimeTranscriptRequestInput,
} from '../validation/realtime.schema';
import { PublicRealtimeCallService } from './public-realtime-call.service';

// Anonymous voice-call surface for the widget — same embed-key auth model and
// same-origin-from-the-iframe CORS story as PublicChatController.
function getClientIp(req: Request): string {
  return req.ip ?? 'unknown';
}

@Controller('public/realtime')
export class PublicRealtimeCallController {
  constructor(
    private readonly realtimeCall: PublicRealtimeCallService,
    private readonly rateLimit: RateLimitService,
  ) {}

  @Post('session')
  session(
    @Body(new ZodValidationPipe(realtimeSessionRequestSchema))
    body: RealtimeSessionRequestInput,
    @Req() req: Request,
  ) {
    const ip = getClientIp(req);
    this.assertAllowed(
      `realtime-call-session:${body.embedKey}:${ip}`,
      REALTIME_CALL_SESSION_RATE_LIMIT_MAX,
      REALTIME_CALL_SESSION_RATE_LIMIT_WINDOW_MS,
    );
    this.assertAllowed(
      `realtime-call-session-daily:${body.embedKey}:${ip}`,
      REALTIME_CALL_SESSION_DAILY_RATE_LIMIT_MAX,
      REALTIME_CALL_SESSION_DAILY_RATE_LIMIT_WINDOW_MS,
    );
    return this.realtimeCall.createSession(body);
  }

  @Post('search')
  search(
    @Body(new ZodValidationPipe(realtimeSearchRequestSchema))
    body: RealtimeSearchRequestInput,
    @Req() req: Request,
  ) {
    const ip = getClientIp(req);
    this.assertAllowed(
      `realtime-call-search:${body.embedKey}:${ip}`,
      REALTIME_CALL_SEARCH_RATE_LIMIT_MAX,
      REALTIME_CALL_SEARCH_RATE_LIMIT_WINDOW_MS,
    );
    return this.realtimeCall.search(body);
  }

  @Post('transcript')
  transcript(
    @Body(new ZodValidationPipe(realtimeTranscriptRequestSchema))
    body: RealtimeTranscriptRequestInput,
    @Req() req: Request,
  ) {
    const ip = getClientIp(req);
    this.assertAllowed(
      `realtime-call-transcript:${body.embedKey}:${ip}`,
      REALTIME_CALL_TRANSCRIPT_RATE_LIMIT_MAX,
      REALTIME_CALL_TRANSCRIPT_RATE_LIMIT_WINDOW_MS,
    );
    return this.realtimeCall.persistTranscript(body);
  }

  private assertAllowed(key: string, limit: number, windowMs: number): void {
    const rl = this.rateLimit.check(key, limit, windowMs);
    if (!rl.allowed) {
      throw new HttpException(
        'Too many requests. Please wait a moment and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
